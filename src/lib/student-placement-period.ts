import { prisma } from "@/lib/prisma";
import { formatDate, formatDateRange } from "@/lib/format-date";
import { getActiveCycleForStudent, getPreferenceStatus, isCycleLocked, type PreferenceStudentStatus } from "@/lib/preference-cycle";

export type StudentPlacementPeriod = {
  // No level on the student's record: no placement period can reach them
  // until their coordinator adds them to one.
  noLevel: boolean;
  cycleId: string | null;
  status: PreferenceStudentStatus;
  cohortName: string | null;
  placementStart: Date | null;
  placementEnd: Date | null;
  deadline: Date | null;
  open: boolean;
  minSelections: number;
  maxSelections: number;
  submittedAt: Date | null;
  shortlist: { id: string; clinicalSiteId: string; siteName: string; location: string | null; rank: number }[];
  availableSites: { id: string; name: string; location: string | null }[];
};

// The placement period a student chooses hospitals for (their level's most
// recent one), with their ranked choices and the sites still to pick from.
// Shared by the dashboard and My placements so both say the same thing.
export async function getStudentPlacementPeriod(student: {
  id: string;
  cohortId: string | null;
  institutionId: string;
}): Promise<StudentPlacementPeriod> {
  const latest = await getActiveCycleForStudent(student.cohortId);
  // Once their placement from it has been posted, the period is done: the
  // placement itself shows under My placements.
  const posted =
    latest &&
    (await prisma.placementProposal.findFirst({
      where: { studentId: student.id, status: "POSTED", batch: { preferenceCycleId: latest.id } },
      select: { id: true },
    }));
  const cycle = posted ? null : latest;
  if (!cycle) {
    return {
      noLevel: !student.cohortId,
      cycleId: null,
      status: "NO_CYCLE",
      cohortName: null,
      placementStart: null,
      placementEnd: null,
      deadline: null,
      open: false,
      minSelections: 0,
      maxSelections: 0,
      submittedAt: null,
      shortlist: [],
      availableSites: [],
    };
  }

  const [prefs, submission, sites, cohort] = await Promise.all([
    prisma.rotationPreference.findMany({
      where: { cycleId: cycle.id, studentId: student.id },
      include: { clinicalSite: true },
      orderBy: { rank: "asc" },
    }),
    prisma.preferenceSubmission.findUnique({
      where: { cycleId_studentId: { cycleId: cycle.id, studentId: student.id } },
    }),
    prisma.clinicalSite.findMany({ where: { institutionId: student.institutionId }, orderBy: { name: "asc" } }),
    prisma.cohort.findUnique({ where: { id: cycle.cohortId }, select: { name: true } }),
  ]);

  const shortlist = prefs.map((p) => ({
    id: p.id,
    clinicalSiteId: p.clinicalSiteId,
    siteName: p.clinicalSite.name,
    location: p.clinicalSite.location,
    rank: p.rank,
  }));
  const chosen = new Set(shortlist.map((s) => s.clinicalSiteId));

  return {
    noLevel: false,
    cycleId: cycle.id,
    status: getPreferenceStatus(cycle, !!submission),
    cohortName: cohort?.name ?? null,
    placementStart: cycle.placementStart,
    placementEnd: cycle.placementEnd,
    deadline: cycle.submissionDeadline,
    open: !isCycleLocked(cycle),
    minSelections: cycle.minSelections,
    maxSelections: cycle.maxSelections,
    submittedAt: submission?.submittedAt ?? null,
    shortlist,
    availableSites: sites.filter((s) => !chosen.has(s.id)).map((s) => ({ id: s.id, name: s.name, location: s.location })),
  };
}

// The props RotationPreferencesSection takes, with dates written out.
export function placementChoicesProps(period: StudentPlacementPeriod) {
  const dates = period.placementStart && period.placementEnd ? formatDateRange(period.placementStart, period.placementEnd) : null;
  return {
    cycleId: period.cycleId,
    status: period.status,
    periodLabel: period.cohortName ? [period.cohortName, dates].filter(Boolean).join(" · ") : dates,
    minSelections: period.minSelections,
    maxSelections: period.maxSelections,
    deadlineLabel: period.deadline ? formatDate(period.deadline) : null,
    submittedAtLabel: period.submittedAt ? formatDate(period.submittedAt) : null,
    shortlist: period.shortlist,
    availableSites: period.availableSites,
  };
}
