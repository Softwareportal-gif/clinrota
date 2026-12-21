import Link from "next/link";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { RecalculateScoreButton } from "@/components/recalculate-score-button";
import { getEffectiveDocStatus, isCompliant } from "@/lib/compliance-status";
import { getSiteContractStatus, isSiteContractIssue } from "@/lib/site-status";
import { rotationPhase, rotationPhaseLabel } from "@/lib/rotation-status";
import { formatDate } from "@/lib/format-date";
import type { Metadata } from "next";

// The layout's "%s · Praxxt" template only reaches child pages, not this one.
export const metadata: Metadata = { title: "Dashboard · Praxxt" };

const WARD_REVIEW_BACKLOG_THRESHOLD_MS = 48 * 60 * 60 * 1000;

// Pulled out of the component body — eslint's react-hooks/purity rule
// flags a direct Date.now()/new Date() call inside a component's own
// function, even for an RSC page like this one where a fresh read per
// request is the entire point. Calling it through a plain helper avoids
// that false positive without changing the behavior.
function wardReviewBackloggedBefore(): Date {
  return new Date(Date.now() - WARD_REVIEW_BACKLOG_THRESHOLD_MS);
}

export default async function CoordinatorDashboard({
  searchParams,
}: {
  searchParams: Promise<{ assigned?: string }>;
}) {
  const assigned = Number((await searchParams).assigned) || 0;
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);

  const [rotations, students, requiredTypes, docs, sites] = await Promise.all([
    prisma.rotation.findMany({
      where: {
        programId: coordinatorProfile.programId,
        status: { not: "CANCELLED" },
      },
      include: {
        student: { include: { user: true } },
        clinicalSite: true,
        siteDepartment: true,
        supervisor: { include: { user: { select: { name: true } } } },
        rotationScore: true,
        competencyEvaluations: { select: { status: true }, take: 1 },
      },
      orderBy: { startDate: "desc" },
    }),
    prisma.studentProfile.findMany({ where: { programId: coordinatorProfile.programId } }),
    prisma.requiredDocumentType.findMany({
      where: { programId: coordinatorProfile.programId, isActive: true },
    }),
    prisma.complianceDocument.findMany({
      where: { student: { programId: coordinatorProfile.programId } },
    }),
    prisma.clinicalSite.findMany({
      where: { institutionId: coordinatorProfile.program.institutionId },
    }),
  ]);

  // First-run setup, in the order the work depends on: a site with a
  // supervisor to place students at, students to place, then a period for
  // them to choose hospitals in. Hidden once every step is done.
  const [cohortCount, siteSupervisorCount, cycleCount] = await Promise.all([
    prisma.cohort.count({ where: { programId: coordinatorProfile.programId } }),
    prisma.wardSupervisorEligibility.count({
      where: { clinicalSite: { institutionId: coordinatorProfile.program.institutionId } },
    }),
    prisma.preferenceCycle.count({ where: { cohort: { programId: coordinatorProfile.programId } } }),
  ]);
  const setupSteps = [
    { done: sites.length > 0, label: "Add a clinical site and its wards", href: "/coordinator/sites/new", action: "Add site" },
    {
      done: siteSupervisorCount > 0,
      label: "Add a clinical supervisor at that site",
      href: sites[0] ? `/coordinator/sites/${sites[0].id}` : "/coordinator/sites",
      action: "Add supervisor",
    },
    { done: cohortCount > 0, label: "Create your year levels (for example Level 300)", href: "/coordinator/cohorts", action: "Cohorts" },
    { done: students.length > 0, label: "Bring in your students from a spreadsheet", href: "/coordinator/students/import", action: "Import students" },
    {
      done: cycleCount > 0,
      label: "Open a placement period so students can choose hospitals",
      href: "/coordinator/preference-cycles/new",
      action: "Open period",
    },
  ];
  const setupDone = setupSteps.filter((s) => s.done).length;

  const [pendingOnboardingCount, flaggedUnitEvaluationsCount, placementsToPostCount] = await Promise.all([
    prisma.studentProfile.count({
      where: {
        programId: coordinatorProfile.programId,
        user: { status: { in: ["IMPORTED", "INVITED"] } },
      },
    }),
    prisma.unitEvaluationRequest.count({
      where: {
        rotation: { programId: coordinatorProfile.programId },
        status: "COMPLETED",
        flagsCheckedAt: null,
        NOT: { flags: { isEmpty: true } },
      },
    }),
    prisma.placementProposal.count({
      where: { status: "PROPOSED", batch: { programId: coordinatorProfile.programId } },
    }),
  ]);

  // Plain count, not a dedicated page — matches the spec's "don't over-build"
  // for this one. Threshold is a fixed 48h, same unit the spec suggested.
  const overdueWardReviewsCount = await prisma.logEntry.count({
    where: {
      status: "SUBMITTED",
      wardAssignmentId: { not: null },
      rotation: { programId: coordinatorProfile.programId },
      submittedAt: { lt: wardReviewBackloggedBefore() },
    },
  });

  const docByStudentType = new Map(docs.map((d) => [`${d.studentId}:${d.requiredDocumentTypeId}`, d]));
  const studentsWithIssuesCount = students.filter((s) =>
    requiredTypes.some((t) => !isCompliant(getEffectiveDocStatus(docByStudentType.get(`${s.id}:${t.id}`))))
  ).length;
  const sitesWithIssuesCount = sites.filter((s) => isSiteContractIssue(getSiteContractStatus(s))).length;

  // Each section is in the sidebar; these are the ones with something
  // waiting, so the dashboard surfaces them rather than repeating the menu.
  const attention = [
    {
      count: placementsToPostCount,
      label: `proposed placement${placementsToPostCount === 1 ? " is" : "s are"} waiting to be posted`,
      action: "Bulk placement",
      href: "/coordinator/placements",
      tone: "bg-blue-100 text-blue-700",
    },
    {
      count: pendingOnboardingCount,
      label: `student${pendingOnboardingCount === 1 ? " hasn't" : "s haven't"} signed in yet`,
      action: "Students",
      href: "/coordinator/students",
      tone: "bg-blue-100 text-blue-700",
    },
    {
      count: studentsWithIssuesCount,
      label: `student${studentsWithIssuesCount === 1 ? " has" : "s have"} missing or expired documents`,
      action: "Compliance",
      href: "/coordinator/compliance",
      tone: "bg-red-100 text-red-700",
    },
    {
      count: sitesWithIssuesCount,
      label: `clinical site${sitesWithIssuesCount === 1 ? " has an" : "s have"} expiring or expired agreement${sitesWithIssuesCount === 1 ? "" : "s"}`,
      action: "Clinical sites",
      href: "/coordinator/sites",
      tone: "bg-amber-100 text-amber-700",
    },
    {
      count: flaggedUnitEvaluationsCount,
      label: `unit evaluation${flaggedUnitEvaluationsCount === 1 ? " was" : "s were"} flagged for a check`,
      action: "Unit evaluations",
      href: "/coordinator/unit-evaluations",
      tone: "bg-amber-100 text-amber-700",
    },
  ].filter((item) => item.count > 0);

  return (
    <main className="pb-12">
      <DashboardHeader
        title="Dashboard"
        actions={
          <Link href="/coordinator/rotations/new" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            Assign rotations
          </Link>
        }
      />
      <div className="max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {assigned > 0 && (
          <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
            Rotation assigned to {assigned} student{assigned === 1 ? "" : "s"}.
          </p>
        )}

        {setupDone < setupSteps.length && (
          <section className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-semibold text-gray-900">Get started</h2>
              <span className="text-xs font-medium text-gray-500">
                {setupDone} of {setupSteps.length} done
              </span>
            </div>
            <p className="mt-1 text-sm text-gray-600">
              Set up your programme once, in this order. Supervisors grade on your{" "}
              <Link href="/coordinator/criteria" className="text-blue-600 hover:underline">
                evaluation criteria
              </Link>
              , which you can change any time.
            </p>
            <ol className="mt-4 divide-y divide-gray-100 border-t border-gray-100">
              {setupSteps.map((step, i) => (
                <li key={step.label} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="flex items-center gap-3">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        step.done ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className={step.done ? "text-gray-400 line-through" : "text-gray-800"}>{step.label}</span>
                  </span>
                  {!step.done && (
                    <Link href={step.href} className="shrink-0 text-xs font-medium text-blue-600 hover:underline">
                      {step.action}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}

        {attention.length > 0 && (
          <section>
            <h2 className="mb-3 text-sm font-semibold text-gray-700">Needs attention</h2>
            <ul className="divide-y divide-gray-200 rounded-md border border-gray-200 bg-white">
              {attention.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="group flex items-center justify-between gap-4 px-4 py-3 text-sm hover:bg-gray-50"
                  >
                    <span className="flex items-center gap-3 text-gray-700">
                      <span
                        className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold ${item.tone}`}
                      >
                        {item.count}
                      </span>
                      {item.label}
                    </span>
                    <span className="shrink-0 text-xs font-medium text-gray-400 group-hover:text-blue-600">{item.action}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {overdueWardReviewsCount > 0 && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {overdueWardReviewsCount} ward-level case{overdueWardReviewsCount === 1 ? "" : "s"} awaiting review
            for more than 48 hours.
          </p>
        )}

        <div>
          <h2 className="mb-3 text-sm font-semibold text-gray-700">Rotations &amp; scores</h2>
          {rotations.length === 0 ? (
            <p className="text-sm text-gray-500">
              No active or completed rotations in this program.
            </p>
          ) : (
            <ul className="divide-y divide-gray-200 rounded-md border border-gray-200 bg-white">
              {rotations.map((rotation) => (
                <li key={rotation.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <Link
                      href={`/coordinator/students/${rotation.studentId}`}
                      className="truncate text-sm font-medium text-gray-900 hover:underline"
                    >
                      {rotation.student.user.name}
                    </Link>
                    <p className="text-xs text-gray-500">
                      <Link href={`/coordinator/scores/${rotation.id}`} className="hover:underline">
                        {rotation.clinicalSite.name}
                        {rotation.siteDepartment ? ` — ${rotation.siteDepartment.name}` : ""} ·{" "}
                        {formatDate(rotation.startDate)} – {formatDate(rotation.endDate)} ·{" "}
                        {rotation.supervisor.user.name} · {rotationPhaseLabel(rotationPhase(rotation))}
                        {" · Eval: "}
                        {rotation.competencyEvaluations[0]?.status === "SUBMITTED"
                          ? "Done"
                          : rotation.competencyEvaluations[0]?.status === "DRAFT"
                            ? "In progress"
                            : "Pending"}
                        {rotation.rotationScore
                          ? ` · ${rotation.rotationScore.finalScore.toFixed(1)}%${
                              rotation.rotationScore.isOverridden ? " (overridden)" : ""
                            } · ${rotation.rotationScore.passed ? "Pass" : "Fail"}`
                          : " · Score: —"}
                      </Link>
                    </p>
                  </div>
                  <RecalculateScoreButton
                    rotationId={rotation.id}
                    hasScore={!!rotation.rotationScore}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}
