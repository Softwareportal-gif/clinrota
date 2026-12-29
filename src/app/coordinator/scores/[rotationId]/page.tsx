import { notFound } from "next/navigation";
import Link from "next/link";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { RecalculateScoreButton } from "@/components/recalculate-score-button";
import { OverrideForm } from "./override-form";
import { formatDate, formatDateTime } from "@/lib/format-date";
import type { Metadata } from "next";
import { checkRequirements } from "@/lib/rotation-requirements";
import { resolveWeights } from "@/lib/scoring";
import { displayParts, fmtPoints } from "@/lib/score-display";

export const metadata: Metadata = { title: "Rotation score" };

function Row({
  label,
  value,
  strong,
  small,
}: {
  label: string;
  value: string;
  strong?: boolean;
  small?: boolean;
}) {
  return (
    <div className={`flex items-center justify-between ${small ? "text-xs" : "text-sm"}`}>
      <dt className={strong ? "font-semibold text-gray-900" : "text-gray-600"}>{label}</dt>
      <dd className={strong ? "font-semibold text-gray-900" : "text-gray-600"}>{value}</dd>
    </div>
  );
}

export default async function ScoreDetailPage({
  params,
}: {
  params: Promise<{ rotationId: string }>;
}) {
  const { rotationId } = await params;
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);

  const rotation = await prisma.rotation.findUnique({
    where: { id: rotationId },
    include: {
      student: { include: { user: true } },
      clinicalSite: true,
      program: { select: { defaultMinHours: true, defaultMinCases: true, scoringConfig: true } },
      rotationScore: { include: { overriddenBy: true } },
    },
  });
  if (!rotation || rotation.programId !== coordinatorProfile.programId) notFound();

  const score = rotation.rotationScore;
  const weights = resolveWeights(rotation.program.scoringConfig);

  // Approved hours and cases against the requirement: a rotation can't pass
  // without them, whatever its score (see computeRotationScore).
  const [hoursAgg, approvedCases] = await Promise.all([
    prisma.timesheetEntry.aggregate({ where: { rotationId, status: "APPROVED" }, _sum: { hours: true } }),
    prisma.logEntry.count({ where: { rotationId, status: "APPROVED" } }),
  ]);
  const approvedHours = hoursAgg._sum.hours ?? 0;
  const requiredHours = rotation.minHoursOverride ?? rotation.program.defaultMinHours;
  const requiredCases = rotation.minCasesOverride ?? rotation.program.defaultMinCases;
  const requirements = checkRequirements({ approvedHours, requiredHours, approvedCases, requiredCases });

  return (
    <main className="pb-12">
      <DashboardHeader back={{ href: "/coordinator", label: "Dashboard" }} title="Score detail" />
      <div className="max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              <Link href={`/coordinator/students/${rotation.studentId}`} className="hover:underline">
                {rotation.student.user.name}
              </Link>
            </h2>
            <p className="text-sm text-gray-500">
              {rotation.clinicalSite.name} · {formatDate(rotation.startDate)} –{" "}
              {formatDate(rotation.endDate)}
            </p>
          </div>
          <RecalculateScoreButton rotationId={rotation.id} hasScore={!!score} />
        </div>

        <div className="rounded-md border border-gray-200 bg-white p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-400">Requirements</p>
          <dl className="space-y-2">
            <Row label="Approved hours" value={requiredHours !== null ? `${approvedHours} of ${requiredHours}` : `${approvedHours} (none required)`} />
            <Row label="Approved cases" value={requiredCases !== null ? `${approvedCases} of ${requiredCases}` : `${approvedCases} (none required)`} />
          </dl>
          <p className={`mt-2 text-xs ${requirements.met ? "text-green-700" : "text-amber-700"}`}>
            {requirements.met ? "Requirements met." : `Can't pass yet: needs ${requirements.missing.join(" and ")}.`}
          </p>
        </div>

        {!score ? (
          <p className="rounded-md border border-gray-200 bg-white p-4 text-sm text-gray-500">
            No results yet. The score starts building up as soon as the supervisor decides a case, approves hours, or a
            ward evaluation comes in. Click Calculate to check now.
          </p>
        ) : (
          <>
            <div className="rounded-md border border-gray-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Score build-up</p>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${score.complete ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-800"}`}
                >
                  {score.complete ? "Final" : "In progress"}
                </span>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-xs text-gray-400">
                    <th className="pb-2 font-medium">Part</th>
                    <th className="pb-2 text-right font-medium">Result</th>
                    <th className="pb-2 text-right font-medium">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {displayParts(score, weights).map((part) => (
                    <tr key={part.key} className="border-b border-gray-50">
                      <td className="py-2 text-gray-700">{part.label}</td>
                      <td className="py-2 text-right text-gray-600">
                        {part.percent === null ? "Not yet" : `${part.percent.toFixed(1)}%`}
                      </td>
                      <td className="py-2 text-right text-gray-900">
                        {fmtPoints(part.earned)} <span className="text-gray-400">of {fmtPoints(part.max)}</span>
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td className="pt-3 font-semibold text-gray-900">{score.complete ? "Computed score" : "Score so far"}</td>
                    <td />
                    <td className="pt-3 text-right font-semibold text-gray-900">
                      {fmtPoints(score.computedFinalScore)} <span className="font-normal text-gray-400">of 100</span>
                    </td>
                  </tr>
                </tbody>
              </table>
              {score.logbookScore !== null && (
                <div className="mt-4 space-y-1 border-t border-gray-100 pt-3">
                  <p className="text-xs font-medium text-gray-500">Logbook made up of</p>
                  <Row small label="— Competency coverage" value={`${(score.logbookCaseCoverageScore ?? 0).toFixed(1)}%`} />
                  <Row small label="— Approval rate" value={`${(score.logbookApprovalRateScore ?? 0).toFixed(1)}%`} />
                  <Row small label="— Timeliness" value={`${(score.logbookTimelinessScore ?? 0).toFixed(1)}%`} />
                  <Row small label="— SOAP completeness" value={`${(score.logbookCompletenessScore ?? 0).toFixed(1)}%`} />
                </div>
              )}
              <p className="mt-3 text-xs text-gray-400">
                Updated {formatDateTime(score.computedAt)}.{" "}
                {score.complete ? "" : "It becomes final when the supervisor submits the final evaluation."}{" "}
                <Link href="/coordinator/scoring-settings" className="text-blue-600 hover:underline">
                  Change the percentages
                </Link>
              </p>
            </div>

            {score.complete && (
              <>
                <div className="rounded-md border border-blue-200 bg-blue-50 p-4">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-blue-500">
                    {score.isOverridden ? "Coordinator override (in effect)" : "Final (not overridden)"}
                  </p>
                  <Row strong label="Final score" value={`${score.finalScore.toFixed(1)}%`} />
                  <Row strong label="Result" value={score.passed ? "Pass" : requirements.met ? "Fail" : "Not passed (requirements not met)"} />
                  {score.passed && !requirements.met && !score.isOverridden && (
                    <p className="mt-2 text-xs text-amber-700">Calculated before the requirements were checked. Recalculate to update the result.</p>
                  )}
                  {score.isOverridden && (
                    <div className="mt-3 space-y-1 border-t border-blue-200 pt-3 text-xs text-blue-700">
                      <p>
                        <span className="font-medium">Reason:</span> {score.overrideReason}
                      </p>
                      <p>
                        <span className="font-medium">By:</span> {score.overriddenBy?.name} ·{" "}
                        {score.overriddenAt ? formatDateTime(score.overriddenAt) : ""}
                      </p>
                    </div>
                  )}
                </div>

                <OverrideForm
                  rotationId={rotation.id}
                  currentFinalScore={score.finalScore}
                  currentReason={score.overrideReason ?? ""}
                />
              </>
            )}
          </>
        )}

        <a
          href={`/coordinator/scores/${rotation.id}/clinical-record`}
          target="_blank"
          rel="noopener"
          className="inline-block rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Print clinical record
        </a>
      </div>
    </main>
  );
}
