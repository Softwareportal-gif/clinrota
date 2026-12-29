"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireProgrammeCoordinator } from "@/lib/require-role";
import { refreshProgramScores } from "@/lib/scoring";
import { SCORE_PARTS } from "@/lib/score-parts";

export type SettingsState = { error?: string; success?: boolean } | undefined;

const percent = z.coerce.number().min(0, "Percentages can't be below 0.").max(100, "Percentages can't be above 100.");

const schema = z.object({
  supervisorWeightPercent: percent,
  logbookWeightPercent: percent,
  unitEvaluationWeightPercent: percent,
  hoursWeightPercent: percent,
  passThreshold: percent,
});

// Clinical and academic coordinators both set how their programme's
// clinical score is made up.
export async function saveScoringConfig(_prevState: SettingsState, formData: FormData): Promise<SettingsState> {
  const { session, profile } = await requireProgrammeCoordinator();

  const parsed = schema.safeParse({
    supervisorWeightPercent: formData.get("supervisorWeightPercent") || 0,
    logbookWeightPercent: formData.get("logbookWeightPercent") || 0,
    unitEvaluationWeightPercent: formData.get("unitEvaluationWeightPercent") || 0,
    hoursWeightPercent: formData.get("hoursWeightPercent") || 0,
    passThreshold: formData.get("passThreshold"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the values entered." };
  }

  const v = parsed.data;
  const total = SCORE_PARTS.reduce((sum, part) => sum + v[part.field], 0);
  if (Math.abs(total - 100) > 0.001) {
    return { error: `The parts add up to ${total}%. Make them add up to exactly 100%.` };
  }

  const weights = {
    supervisorWeight: v.supervisorWeightPercent / 100,
    logbookWeight: v.logbookWeightPercent / 100,
    unitEvaluationWeight: v.unitEvaluationWeightPercent / 100,
    hoursWeight: v.hoursWeightPercent / 100,
    passThreshold: v.passThreshold,
    updatedById: session.user.id,
  };
  await prisma.scoringConfig.upsert({
    where: { programId: profile.programId },
    create: { programId: profile.programId, ...weights },
    update: weights,
  });

  // Every placement's score follows the new weights straight away.
  await refreshProgramScores(profile.programId);

  revalidatePath("/coordinator", "layout");
  revalidatePath("/academic", "layout");
  return { success: true };
}
