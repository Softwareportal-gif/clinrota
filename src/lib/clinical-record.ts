import { prisma } from "@/lib/prisma";
import { computeRotationScore, unitEvaluationPercent } from "@/lib/scoring";
import { parseRatings } from "@/lib/unit-evaluation";

// Everything printed on one placement's clinical record: who, where, when,
// the score built up from its parts, and the evidence behind it (approved
// cases, hours, weekly ward evaluations and the final evaluation).
export async function getClinicalRecordData(rotationId: string) {
  const rotation = await prisma.rotation.findUnique({
    where: { id: rotationId },
    include: {
      student: { include: { user: { select: { name: true, email: true } }, cohort: true } },
      program: { include: { institution: { include: { settings: true } } } },
      clinicalSite: true,
      siteDepartment: true,
      supervisor: { include: { user: { select: { name: true } } } },
      rotationScore: { include: { overriddenBy: { select: { name: true } } } },
      wardAssignments: { orderBy: { startedAt: "asc" }, select: { wardName: true } },
    },
  });
  if (!rotation) return null;

  const [score, cases, hours, unitEvaluations, finalEvaluation] = await Promise.all([
    computeRotationScore(rotationId),
    prisma.logEntry.findMany({
      where: { rotationId, status: "APPROVED" },
      orderBy: { occurredAt: "asc" },
      select: {
        id: true,
        caseTitle: true,
        occurredAt: true,
        wardName: true,
        wardAssignment: { select: { wardName: true } },
        review: { select: { reviewedAt: true, supervisor: { select: { name: true } } } },
      },
    }),
    prisma.timesheetEntry.aggregate({ where: { rotationId, status: "APPROVED" }, _sum: { hours: true } }),
    prisma.unitEvaluationRequest.findMany({
      where: { rotationId, status: "COMPLETED" },
      orderBy: { periodStart: "asc" },
      select: {
        unitName: true,
        periodStart: true,
        periodEnd: true,
        evaluatorFullName: true,
        evaluatorName: true,
        evaluatorRank: true,
        evaluatorPin: true,
        ratings: true,
        completedAt: true,
      },
    }),
    prisma.competencyEvaluation.findFirst({
      where: { rotationId, studentId: rotation.studentId, status: "SUBMITTED" },
      select: { evaluationDate: true, supervisor: { select: { name: true } } },
    }),
  ]);

  const wards = [
    ...new Set(
      [...rotation.wardAssignments.map((w) => w.wardName), ...cases.map((c) => c.wardName ?? c.wardAssignment?.wardName)]
        .filter((w): w is string => !!w && w.trim() !== "")
        .map((w) => w.trim())
    ),
  ];

  return {
    rotation,
    institutionName: rotation.program.institution.name,
    departmentName: rotation.program.institution.settings?.departmentName ?? null,
    wards,
    score: score.scoreable ? score : null,
    stored: rotation.rotationScore,
    approvedHours: hours._sum.hours ?? 0,
    requiredHours: rotation.minHoursOverride ?? rotation.program.defaultMinHours,
    requiredCases: rotation.minCasesOverride ?? rotation.program.defaultMinCases,
    cases: cases.map((c) => ({
      id: c.id,
      date: c.occurredAt,
      title: c.caseTitle,
      ward: c.wardName ?? c.wardAssignment?.wardName ?? null,
      approvedBy: c.review?.supervisor?.name ?? null,
    })),
    unitEvaluations: unitEvaluations.map((u) => ({
      unitName: u.unitName,
      periodStart: u.periodStart,
      periodEnd: u.periodEnd,
      evaluator: u.evaluatorFullName ?? u.evaluatorName,
      rank: u.evaluatorRank,
      licence: u.evaluatorPin,
      percent: unitEvaluationPercent([u.ratings]),
      itemCount: Object.keys(parseRatings(u.ratings)).length,
    })),
    finalEvaluation: finalEvaluation
      ? { date: finalEvaluation.evaluationDate, supervisorName: finalEvaluation.supervisor.name }
      : null,
  };
}

export type ClinicalRecordData = NonNullable<Awaited<ReturnType<typeof getClinicalRecordData>>>;
