"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { appBaseUrl } from "@/lib/app-url";
import { formatDate, formatDateRange } from "@/lib/format-date";
import { placementPeriodOpenEmailHtml, sendEmail } from "@/lib/email";
import { logAudit } from "@/lib/audit-log";

export type FormState = { error?: string } | undefined;

const schema = z.object({
  cohortId: z.string().min(1, "Choose the level."),
  minSelections: z.coerce.number().int().min(1, "Minimum must be at least 1."),
  maxSelections: z.coerce.number().int().min(1),
  submissionDeadline: z.string().min(1, "Set the deadline for choices."),
  placementStart: z.string().min(1, "Enter the placement start date."),
  placementEnd: z.string().min(1, "Enter the placement end date."),
});

// Opens a clinical placement period for one level: students rank hospitals
// until the deadline, then the coordinator proposes placements from their
// choices (Bulk placement) and posts them.
export async function createPreferenceCycle(_prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);

  const parsed = schema.safeParse({
    cohortId: formData.get("cohortId"),
    minSelections: formData.get("minSelections"),
    maxSelections: formData.get("maxSelections"),
    submissionDeadline: formData.get("submissionDeadline"),
    placementStart: formData.get("placementStart"),
    placementEnd: formData.get("placementEnd"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }
  if (parsed.data.maxSelections < parsed.data.minSelections) {
    return { error: "Maximum must be at least the minimum." };
  }

  const deadline = new Date(parsed.data.submissionDeadline);
  if (Number.isNaN(deadline.getTime())) return { error: "Invalid deadline." };
  if (deadline.getTime() <= Date.now()) return { error: "The deadline must be in the future." };
  // Date inputs give YYYY-MM-DD, read as UTC days like every other date here.
  const placementStart = new Date(parsed.data.placementStart);
  const placementEnd = new Date(parsed.data.placementEnd);
  if (Number.isNaN(placementStart.getTime()) || Number.isNaN(placementEnd.getTime())) return { error: "Invalid placement dates." };
  if (placementEnd < placementStart) return { error: "The placement must end on or after it starts." };
  if (placementStart < deadline) return { error: "The deadline for choices must come before the placement starts." };

  const cohort = await prisma.cohort.findUnique({ where: { id: parsed.data.cohortId } });
  if (!cohort || cohort.programId !== coordinatorProfile.programId) {
    return { error: "Level not found." };
  }
  const open = await prisma.preferenceCycle.findFirst({
    where: { cohortId: cohort.id, lockedAt: null, submissionDeadline: { gt: new Date() } },
  });
  if (open) return { error: `${cohort.name} already has an open placement period. Close it first.` };

  const cycle = await prisma.preferenceCycle.create({
    data: {
      cohortId: cohort.id,
      minSelections: parsed.data.minSelections,
      maxSelections: parsed.data.maxSelections,
      submissionDeadline: deadline,
      placementStart,
      placementEnd,
    },
  });
  await logAudit({
    actorId: session.user.id,
    action: "PLACEMENT_PERIOD_OPENED",
    entityType: "PreferenceCycle",
    entityId: cycle.id,
    afterData: { cohort: cohort.name, placementStart, placementEnd, submissionDeadline: deadline },
  });

  if (formData.get("notify") === "on") {
    const students = await prisma.studentProfile.findMany({
      where: { cohortId: cohort.id, user: { isActive: true, status: "ACTIVE" } },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    const dates = formatDateRange(placementStart, placementEnd);
    const due = formatDate(deadline);
    await prisma.notification.createMany({
      data: students.map((s) => ({
        userId: s.user.id,
        type: "PLACEMENT_PERIOD_OPEN",
        title: "Choose your clinical placement",
        body: `Placement ${dates}. Rank your hospitals by ${due}.`,
        relatedEntityType: "PreferenceCycle",
        relatedEntityId: cycle.id,
      })),
    });
    for (const s of students) {
      await sendEmail({
        to: s.user.email,
        subject: `Choose your clinical placement by ${due}`,
        html: placementPeriodOpenEmailHtml({
          studentName: s.user.name,
          programName: coordinatorProfile.program.name,
          placementDates: dates,
          deadline: due,
          minSelections: cycle.minSelections,
          maxSelections: cycle.maxSelections,
          preferencesUrl: `${appBaseUrl()}/student/preferences`,
        }),
      });
    }
  }

  redirect("/coordinator/preference-cycles");
}

// Closes a period before its deadline, so placements can be proposed now.
export async function closePreferenceCycle(cycleId: string): Promise<{ error?: string }> {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);
  const updated = await prisma.preferenceCycle.updateMany({
    where: { id: cycleId, lockedAt: null, cohort: { programId: coordinatorProfile.programId } },
    data: { lockedAt: new Date() },
  });
  if (updated.count === 0) return { error: "That period is already closed." };
  await logAudit({ actorId: session.user.id, action: "PLACEMENT_PERIOD_CLOSED", entityType: "PreferenceCycle", entityId: cycleId });
  revalidatePath("/coordinator/preference-cycles");
  return {};
}
