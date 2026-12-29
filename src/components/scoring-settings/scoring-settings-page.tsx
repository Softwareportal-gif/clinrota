import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { DEFAULT_PASS_THRESHOLD, resolveWeights } from "@/lib/scoring";
import { SCORE_PARTS, type ScorePartKey } from "@/lib/score-parts";
import { ScoringSettingsForm } from "./scoring-settings-form";

export async function ScoringSettingsPage({ programId, programName }: { programId: string; programName: string }) {
  const config = await prisma.scoringConfig.findUnique({ where: { programId } });
  const weights = resolveWeights(config);
  const initialPercents = Object.fromEntries(
    SCORE_PARTS.map((p) => [p.key, Math.round(weights[p.key] * 1000) / 10])
  ) as Record<ScorePartKey, number>;

  return (
    <main className="pb-12">
      <DashboardHeader title="Clinical score" />
      <div className="max-w-2xl space-y-4 px-4 py-8 sm:px-6">
        <p className="text-sm text-gray-500">Programme: {programName}</p>
        <ScoringSettingsForm
          initialPercents={initialPercents}
          initialPassThreshold={config?.passThreshold ?? DEFAULT_PASS_THRESHOLD}
        />
      </div>
    </main>
  );
}
