"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { getStudentProfileByUserId } from "@/lib/student";
import { canLogAgainst, LOGGING_GRACE_DAYS } from "@/lib/rotation-status";
import { normalizeWardName } from "@/lib/ward";
import { consume, ipFrom, LIMITS } from "@/lib/rate-limit";
import { dayEnd, dayStart, linkExpiry, MAX_PERIOD_DAYS, RESEND_COOLDOWN_MINUTES } from "@/lib/unit-evaluation";
import { sendUnitEvaluationEmail } from "@/lib/unit-evaluation-server";

export type UnitEvalFormState = { error?: string } | undefined;
export type UnitEvalActionResult = { error?: string; success?: string };

const DAY = 24 * 60 * 60 * 1000;

const evaluatorSchema = z.object({
  evaluatorName: z.string().trim().min(2, "Enter the evaluator's name.").max(100),
  evaluatorEmail: z.string().trim().toLowerCase().max(200).pipe(z.email("Enter a valid email address.")),
});

// The evaluator must be staff, not the student or another student account.
async function evaluatorEmailProblem(email: string, studentEmail: string): Promise<string | null> {
  if (email === studentEmail.toLowerCase()) return "Enter your supervisor's email, not your own.";
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { role: true },
  });
  if (user && (user.role === "STUDENT" || user.role === "LEARNER")) {
    return "That email belongs to a student. Enter the email of the staff member who supervised you.";
  }
  return null;
}

async function requestMeta() {
  const h = await headers();
  return { ip: ipFrom(h.get("x-forwarded-for")), userAgent: (h.get("user-agent") ?? "").slice(0, 300) };
}

export async function createUnitEvaluationRequest(
  _prev: UnitEvalFormState,
  formData: FormData
): Promise<UnitEvalFormState> {
  const session = await requireRole("STUDENT");
  const student = await getStudentProfileByUserId(session.user.id);

  const parsed = z
    .object({
      rotationId: z.string().min(1, "Choose a placement."),
      unitName: z.string(),
      periodStart: z.iso.date("Enter the first day."),
      periodEnd: z.iso.date("Enter the last day."),
    })
    .and(evaluatorSchema)
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const data = parsed.data;

  const unitName = normalizeWardName(data.unitName);
  if (!unitName || unitName.length < 2) return { error: "Enter the unit or ward you worked on." };

  const rotation = await prisma.rotation.findFirst({ where: { id: data.rotationId, studentId: student.id } });
  if (!rotation) return { error: "Placement not found." };
  if (!canLogAgainst(rotation)) {
    return { error: `You can request evaluations during a placement and up to ${LOGGING_GRACE_DAYS} days after it ends.` };
  }

  const periodStart = dayStart(new Date(data.periodStart));
  const periodEnd = dayStart(new Date(data.periodEnd));
  if (periodEnd < periodStart) return { error: "The last day must be on or after the first day." };
  if (periodEnd.getTime() - periodStart.getTime() > (MAX_PERIOD_DAYS - 1) * DAY) {
    return { error: `An evaluation can cover at most ${MAX_PERIOD_DAYS} days.` };
  }
  if (periodStart < dayStart(rotation.startDate) || periodEnd > dayEnd(rotation.endDate)) {
    return { error: "The dates must fall within your placement." };
  }
  if (periodStart > new Date()) return { error: "The period can't start in the future." };

  const emailProblem = await evaluatorEmailProblem(data.evaluatorEmail, student.user.email);
  if (emailProblem) return { error: emailProblem };

  const overlapping = await prisma.unitEvaluationRequest.findFirst({
    where: {
      rotationId: rotation.id,
      unitName: { equals: unitName, mode: "insensitive" },
      status: { in: ["PENDING", "COMPLETED"] },
      periodStart: { lte: periodEnd },
      periodEnd: { gte: periodStart },
      OR: [{ status: "COMPLETED" }, { expiresAt: { gt: new Date() } }],
    },
  });
  if (overlapping) {
    return { error: `You already have an evaluation for ${unitName} covering some of these days.` };
  }

  if (!(await consume(`unit-eval-request:${student.id}`, LIMITS.unitEvaluationRequest))) {
    return { error: "You've sent a lot of requests today. Try again tomorrow." };
  }

  const meta = await requestMeta();
  const request = await prisma.unitEvaluationRequest.create({
    data: {
      rotationId: rotation.id,
      studentId: student.id,
      unitName,
      periodStart,
      periodEnd,
      evaluatorName: data.evaluatorName,
      evaluatorEmail: data.evaluatorEmail,
      expiresAt: linkExpiry(),
      lastSentAt: new Date(),
      requestIp: meta.ip,
      requestUserAgent: meta.userAgent,
    },
  });

  const sent = await sendUnitEvaluationEmail(request.id, false);
  revalidatePath("/student/unit-evaluations");
  redirect(`/student/unit-evaluations/${request.id}${sent.ok ? "?sent=1" : "?emailFailed=1"}`);
}

async function loadOwnRequest(id: string) {
  const session = await requireRole("STUDENT");
  const student = await getStudentProfileByUserId(session.user.id);
  const request = await prisma.unitEvaluationRequest.findFirst({ where: { id, studentId: student.id } });
  return { student, request };
}

export async function resendUnitEvaluation(id: string): Promise<UnitEvalActionResult> {
  const { request } = await loadOwnRequest(id);
  if (!request || request.status !== "PENDING") return { error: "This request can't be resent." };
  if (request.lastSentAt && Date.now() - request.lastSentAt.getTime() < RESEND_COOLDOWN_MINUTES * 60 * 1000) {
    return { error: `You can resend once every ${RESEND_COOLDOWN_MINUTES} minutes.` };
  }
  // Resending also restarts the link's validity, so an expired one comes back.
  await prisma.unitEvaluationRequest.update({
    where: { id },
    data: { lastSentAt: new Date(), expiresAt: linkExpiry(), reminderSentAt: null },
  });
  const sent = await sendUnitEvaluationEmail(id, false);
  revalidatePath(`/student/unit-evaluations/${id}`);
  return sent.ok
    ? { success: `Sent again to ${request.evaluatorEmail}.` }
    : { error: "The email couldn't be sent. Show the QR code or share the link instead." };
}

export async function updateUnitEvaluator(
  id: string,
  _prev: UnitEvalFormState,
  formData: FormData
): Promise<UnitEvalFormState> {
  const { student, request } = await loadOwnRequest(id);
  if (!request || request.status !== "PENDING") return { error: "This request can't be changed." };

  const parsed = evaluatorSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const emailProblem = await evaluatorEmailProblem(parsed.data.evaluatorEmail, student.user.email);
  if (emailProblem) return { error: emailProblem };

  // A new version retires the link already sent to the old address.
  await prisma.unitEvaluationRequest.update({
    where: { id },
    data: {
      evaluatorName: parsed.data.evaluatorName,
      evaluatorEmail: parsed.data.evaluatorEmail,
      linkVersion: { increment: 1 },
      lastSentAt: new Date(),
      expiresAt: linkExpiry(),
      reminderSentAt: null,
    },
  });
  const sent = await sendUnitEvaluationEmail(id, false);
  revalidatePath(`/student/unit-evaluations/${id}`);
  redirect(`/student/unit-evaluations/${id}${sent.ok ? "?sent=1" : "?emailFailed=1"}`);
}

export async function cancelUnitEvaluation(id: string): Promise<UnitEvalActionResult> {
  const { request } = await loadOwnRequest(id);
  if (!request || request.status !== "PENDING") return { error: "This request can't be withdrawn." };
  await prisma.unitEvaluationRequest.update({ where: { id }, data: { status: "CANCELLED" } });
  revalidatePath("/student/unit-evaluations");
  revalidatePath(`/student/unit-evaluations/${id}`);
  return { success: "Request withdrawn. The link no longer works." };
}
