"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { logAudit } from "@/lib/audit-log";
import { refreshRotationScoreQuietly } from "@/lib/scoring";

export type CoordinatorUnitEvalResult = { error?: string; success?: string };

async function loadInProgram(id: string) {
  const session = await requireRole("COORDINATOR");
  const coordinator = await getCoordinatorProfileByUserId(session.user.id);
  const request = await prisma.unitEvaluationRequest.findFirst({
    where: { id, rotation: { programId: coordinator.programId } },
  });
  return { session, request };
}

export async function markUnitEvaluationChecked(id: string): Promise<CoordinatorUnitEvalResult> {
  const { session, request } = await loadInProgram(id);
  if (!request || request.status !== "COMPLETED") return { error: "Evaluation not found." };
  await prisma.unitEvaluationRequest.update({ where: { id }, data: { flagsCheckedAt: new Date() } });
  await logAudit({
    actorId: session.user.id,
    action: "UNIT_EVALUATION_FLAGS_CHECKED",
    entityType: "UnitEvaluationRequest",
    entityId: id,
    afterData: { flags: request.flags },
  });
  revalidatePath("/coordinator/unit-evaluations");
  revalidatePath("/coordinator");
  return { success: "Marked as checked." };
}

// Sets a completed evaluation aside, and puts back to "submitted" every case
// it decided that the student hasn't changed since, so the main supervisor
// reviews those instead.
export async function voidUnitEvaluation(id: string, reason: string): Promise<CoordinatorUnitEvalResult> {
  const { session, request } = await loadInProgram(id);
  if (!request || request.status !== "COMPLETED") return { error: "Evaluation not found." };
  const trimmed = reason.trim().slice(0, 500);
  if (!trimmed) return { error: "Give a reason for voiding it." };

  const reverted = await prisma.$transaction(async (tx) => {
    await tx.unitEvaluationRequest.update({ where: { id }, data: { status: "VOIDED", flagsCheckedAt: new Date() } });
    const reviews = await tx.supervisorReview.findMany({
      where: { unitEvaluationRequestId: id },
      include: { logEntry: { select: { status: true } } },
    });
    let count = 0;
    for (const review of reviews) {
      if (review.logEntry.status !== review.decision) continue;
      await tx.logEntry.update({ where: { id: review.logEntryId }, data: { status: "SUBMITTED" } });
      await tx.supervisorReview.delete({ where: { id: review.id } });
      count++;
    }
    return count;
  });

  await logAudit({
    actorId: session.user.id,
    action: "UNIT_EVALUATION_VOIDED",
    entityType: "UnitEvaluationRequest",
    entityId: id,
    afterData: { reason: trimmed, revertedEntries: reverted, flags: request.flags },
  });
  await refreshRotationScoreQuietly(request.rotationId);
  revalidatePath("/coordinator/unit-evaluations");
  revalidatePath("/coordinator");
  return {
    success: `Voided.${reverted > 0 ? ` ${reverted} case${reverted === 1 ? "" : "s"} sent back to the main supervisor for review.` : ""}`,
  };
}
