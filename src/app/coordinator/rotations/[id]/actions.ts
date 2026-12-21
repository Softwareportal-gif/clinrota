"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { renderToBuffer } from "@react-pdf/renderer";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { logAudit } from "@/lib/audit-log";
import { statusForNewRotation, rotationPhase } from "@/lib/rotation-status";
import { sendEmail, escapeHtml } from "@/lib/email";
import { SupervisorCertificateDocument, type CertificateData } from "./SupervisorCertificateDocument";
import { createPlacementLetter, emailSupervisorCopy, unletteredGroupFor } from "@/lib/placement-letter-server";

export type RotationEditState = { error?: string; done?: string } | undefined;

// The rotation, only if it belongs to this coordinator's program.
async function ownRotation(rotationId: string) {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);
  const rotation = await prisma.rotation.findFirst({
    where: { id: rotationId, programId: coordinatorProfile.programId },
  });
  return { session, coordinatorProfile, rotation };
}

function refresh(rotationId: string) {
  revalidatePath("/coordinator/rotations");
  revalidatePath(`/coordinator/rotations/${rotationId}`);
  revalidatePath("/coordinator");
}

const editSchema = z.object({
  supervisorId: z.string().min(1, "Select a supervisor."),
  siteDepartmentId: z.string().optional(),
  startDate: z.string().min(1, "Enter a start date."),
  endDate: z.string().min(1, "Enter an end date."),
});

// Change the supervisor, ward or dates: the wrong supervisor was picked, or
// the placement moved. A cancelled rotation stays cancelled.
export async function updateRotation(rotationId: string, _prev: RotationEditState, formData: FormData): Promise<RotationEditState> {
  const { session, coordinatorProfile, rotation } = await ownRotation(rotationId);
  if (!rotation) return { error: "Rotation not found." };

  const parsed = editSchema.safeParse({
    supervisorId: formData.get("supervisorId"),
    siteDepartmentId: formData.get("siteDepartmentId") || undefined,
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const startDate = new Date(parsed.data.startDate);
  const endDate = new Date(parsed.data.endDate);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return { error: "Enter valid dates." };
  if (endDate < startDate) return { error: "The end date must be on or after the start date." };

  const supervisor = await prisma.supervisorProfile.findFirst({
    where: { id: parsed.data.supervisorId, user: { institutionId: coordinatorProfile.program.institutionId } },
  });
  if (!supervisor) return { error: "Supervisor not found." };
  if (parsed.data.siteDepartmentId) {
    const department = await prisma.siteDepartment.findFirst({
      where: { id: parsed.data.siteDepartmentId, clinicalSiteId: rotation.clinicalSiteId },
    });
    if (!department) return { error: "That ward isn't part of this rotation's site." };
  }

  const updated = await prisma.rotation.update({
    where: { id: rotation.id },
    data: {
      supervisorId: supervisor.id,
      siteDepartmentId: parsed.data.siteDepartmentId ?? null,
      startDate,
      endDate,
      // New dates decide the state again, unless it was cancelled.
      status: rotation.status === "CANCELLED" ? "CANCELLED" : statusForNewRotation(startDate),
    },
  });
  await logAudit({
    actorId: session.user.id,
    action: "ROTATION_UPDATED",
    entityType: "Rotation",
    entityId: rotation.id,
    afterData: {
      before: { supervisorId: rotation.supervisorId, siteDepartmentId: rotation.siteDepartmentId, startDate: rotation.startDate, endDate: rotation.endDate },
      after: { supervisorId: updated.supervisorId, siteDepartmentId: updated.siteDepartmentId, startDate: updated.startDate, endDate: updated.endDate },
    },
  });
  refresh(rotation.id);
  return { done: "Rotation updated." };
}

// End a rotation today: the student left early, or the placement finished sooner.
export async function endRotationNow(rotationId: string): Promise<void> {
  const { session, rotation } = await ownRotation(rotationId);
  if (!rotation || rotation.status === "CANCELLED") return;
  const today = new Date(new Date().toISOString().slice(0, 10));
  const endDate = today < rotation.startDate ? rotation.startDate : today;
  await prisma.rotation.update({ where: { id: rotation.id }, data: { status: "COMPLETED", endDate } });
  await logAudit({
    actorId: session.user.id,
    action: "ROTATION_ENDED_EARLY",
    entityType: "Rotation",
    entityId: rotation.id,
    afterData: { previousEndDate: rotation.endDate, endDate },
  });
  refresh(rotation.id);
}

export async function cancelRotation(rotationId: string): Promise<void> {
  const { session, rotation } = await ownRotation(rotationId);
  if (!rotation || rotation.status === "CANCELLED") return;
  await prisma.rotation.update({ where: { id: rotation.id }, data: { status: "CANCELLED" } });
  await logAudit({
    actorId: session.user.id,
    action: "ROTATION_CANCELLED",
    entityType: "Rotation",
    entityId: rotation.id,
    afterData: { previousStatus: rotation.status },
  });
  refresh(rotation.id);
}

// Undo a cancel: the dates decide the state again. (An early end is undone
// by editing the end date.)
export async function restoreRotation(rotationId: string): Promise<void> {
  const { session, rotation } = await ownRotation(rotationId);
  if (!rotation || rotation.status !== "CANCELLED") return;
  await prisma.rotation.update({ where: { id: rotation.id }, data: { status: statusForNewRotation(rotation.startDate) } });
  await logAudit({
    actorId: session.user.id,
    action: "ROTATION_RESTORED",
    entityType: "Rotation",
    entityId: rotation.id,
    afterData: { previousStatus: rotation.status },
  });
  refresh(rotation.id);
}

export type CertificateState = { error?: string; done?: string } | undefined;

// Generates a supervisor acknowledgment PDF and emails it to the supervisor.
// Only available for COMPLETED rotations.
export async function sendSupervisorCertificate(rotationId: string): Promise<CertificateState> {
  const { session, coordinatorProfile, rotation } = await ownRotation(rotationId);
  if (!rotation) return { error: "Rotation not found." };
  if (rotationPhase(rotation) !== "COMPLETED") return { error: "Certificates can only be sent for completed rotations." };

  const fullRotation = await prisma.rotation.findUnique({
    where: { id: rotation.id },
    include: {
      student: { include: { user: { select: { name: true } } } },
      supervisor: { include: { user: { select: { name: true, email: true } } } },
      clinicalSite: { select: { name: true } },
      siteDepartment: { select: { name: true } },
      logEntries: { select: { id: true }, where: { status: "APPROVED" } },
    },
  });
  if (!fullRotation) return { error: "Rotation not found." };

  const supervisorEmail = fullRotation.supervisor.user.email;
  if (!supervisorEmail) return { error: "No email address found for this supervisor." };

  // Load institution settings
  const [institution, settings] = await Promise.all([
    prisma.institution.findUnique({
      where: { id: coordinatorProfile.program.institutionId },
      select: { name: true },
    }),
    prisma.institutionSettings.findUnique({
      where: { institutionId: coordinatorProfile.program.institutionId },
    }),
  ]);

  // Approximate supervision hours from rotation duration (working days × 8h)
  const msPerDay = 86400000;
  const durationDays = Math.round((fullRotation.endDate.getTime() - fullRotation.startDate.getTime()) / msPerDay) + 1;
  const workingDays = Math.round(durationDays * 5 / 7);
  const totalHours = workingDays * 8;

  const certData: CertificateData = {
    supervisorName: fullRotation.supervisor.user.name ?? "Supervisor",
    supervisorTitle: fullRotation.supervisor.professionalTitle ?? null,
    studentName: fullRotation.student.user.name ?? "Student",
    clinicalSiteName: fullRotation.clinicalSite.name ?? "Clinical site",
    departmentName: fullRotation.siteDepartment?.name ?? null,
    startDate: fullRotation.startDate,
    endDate: fullRotation.endDate,
    totalCases: fullRotation.logEntries.length,
    totalHours,
    institutionName: institution?.name ?? "Institution",
    institutionDepartment: settings?.departmentName ?? null,
    institutionAddress: settings?.address ?? null,
    signatoryName: settings?.certificateSignatoryName ?? null,
    signatoryTitle: settings?.certificateSignatoryTitle ?? null,
    logoUrl: settings?.logoUrl
      ? settings.logoUrl.startsWith("data:")
        ? settings.logoUrl
        : `${process.env.NEXTAUTH_URL ?? ""}${settings.logoUrl}`
      : null,
  };

  let pdfBuffer: Buffer;
  try {
    pdfBuffer = await renderToBuffer(SupervisorCertificateDocument({ data: certData }));
  } catch (err) {
    console.error("[certificate] PDF generation failed:", err);
    return { error: "Failed to generate the certificate PDF. Try again." };
  }

  const supervisorName = certData.supervisorName;
  const supervisorFirstName = supervisorName.split(" ").pop() ?? supervisorName;
  const studentName = certData.studentName;
  const studentFirstName = studentName.split(" ")[0] ?? studentName;
  const institutionName = escapeHtml(institution?.name ?? "Praxxt");
  const programName = escapeHtml(settings?.departmentName ?? institution?.name ?? "Clinical Programme");
  const startFmt = fullRotation.startDate.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
  const endFmt = fullRotation.endDate.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });

  const result = await sendEmail({
    to: supervisorEmail,
    subject: `Certificate of Clinical Supervision — ${studentName}`,
    html: `
      <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; color: #111;">
        <p>Hello ${escapeHtml(supervisorFirstName)},</p>
        <p>
          Thank you so much for your work in instructing
          <strong>${escapeHtml(studentName)}</strong> during
          <strong>${programName}</strong>, ${startFmt}&nbsp;–&nbsp;${endFmt}.
        </p>
        <p>
          We appreciate you spending <strong>${totalHours} hours</strong> with ${escapeHtml(studentFirstName)}
          and hope that you will use this email to calculate the appropriate CEUs based on your
          institution's guidelines.
        </p>
        <p>
          Your certificate of appreciation is attached as a PDF. Thank you for your contribution
          to clinical training — it makes a real difference.
        </p>
        <p style="margin-top: 32px;">
          Warm regards,<br />
          <strong>${institutionName}</strong>
        </p>
        <hr style="margin: 32px 0; border: none; border-top: 1px solid #e5e7eb;" />
        <p style="font-size: 12px; color: #9ca3af;">Powered by Praxxt · www.praxxt.com</p>
      </div>
    `,
    attachments: [
      {
        filename: `supervisor-certificate-${studentName.replace(/\s+/g, "-").toLowerCase()}.pdf`,
        content: pdfBuffer,
      },
    ],
  });

  if (!result.ok) return { error: result.error };

  await logAudit({
    actorId: session.user.id,
    action: "SUPERVISOR_CERTIFICATE_SENT",
    entityType: "Rotation",
    entityId: rotation.id,
    afterData: { supervisorEmail },
  });

  return { done: `Certificate sent to ${supervisorEmail}.` };
}

// A placement letter for a placement made one at a time, covering every
// placement without a letter that shares its hospital, supervisor and dates.
export async function createLetterForRotation(rotationId: string): Promise<{ error?: string }> {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);
  const group = await unletteredGroupFor(rotationId, coordinatorProfile.programId);
  if (!group.includes(rotationId)) return { error: "This placement already has a letter, or was cancelled." };
  const made = await createPlacementLetter(coordinatorProfile.id, group);
  if ("error" in made) return { error: made.error };
  await logAudit({
    actorId: session.user.id,
    action: "PLACEMENT_LETTER_CREATED",
    entityType: "PlacementLetter",
    entityId: made.letterId,
    afterData: { rotations: group.length },
  });
  const emailed = await emailSupervisorCopy(made.letterId);
  revalidatePath(`/coordinator/rotations/${rotationId}`);
  return emailed ? {} : { error: "The letter was made, but the supervisor's email couldn't be sent." };
}
