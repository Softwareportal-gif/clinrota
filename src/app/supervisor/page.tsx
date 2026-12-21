import Link from "next/link";
import { requireRole } from "@/lib/require-role";
import { getSupervisorProfileByUserId } from "@/lib/supervisor";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { formatDateRange } from "@/lib/format-date";
import { PendingReviewList } from "./pending-review-list";
import type { Metadata } from "next";

// The layout's "%s · Praxxt" template only reaches child pages, not this one.
// Outside the component, as react-hooks/purity flags Date.now() inside it.
function lettersSince(): Date {
  return new Date(Date.now() - 30 * 86_400_000);
}

export const metadata: Metadata = { title: "Pending review · Praxxt" };

export default async function SupervisorDashboard() {
  const session = await requireRole("SUPERVISOR");
  const supervisorProfile = await getSupervisorProfileByUserId(session.user.id);

  const pending = await prisma.logEntry.findMany({
    where: {
      status: "SUBMITTED",
      // Still reviewable after the rotation ends; only cancelled ones drop out.
      rotation: { supervisorId: supervisorProfile.id, status: { not: "CANCELLED" } },
    },
    include: {
      student: { include: { user: true } },
      rotation: { include: { clinicalSite: true } },
    },
    orderBy: { submittedAt: "desc" },
  });

  const [isWardEligible, wardPendingCount] = await Promise.all([
    prisma.wardSupervisorEligibility.findFirst({ where: { supervisorProfileId: supervisorProfile.id } }),
    prisma.logEntry.count({
      where: { status: "SUBMITTED", wardAssignment: { wardSupervisorId: supervisorProfile.id, endedAt: null } },
    }),
  ]);

  const activeRotations = await prisma.rotation.findMany({
    // Started and not cancelled: evaluations are often finished after the end date.
    where: { supervisorId: supervisorProfile.id, status: { not: "CANCELLED" }, startDate: { lte: new Date() } },
    orderBy: { startDate: "desc" },
    include: { student: { include: { user: true } }, clinicalSite: true },
  });
  const evaluations = await prisma.competencyEvaluation.findMany({
    where: { rotationId: { in: activeRotations.map((r) => r.id) } },
  });
  const evaluationByRotation = new Map(evaluations.map((e) => [e.rotationId, e]));
  // Letters for groups still to come or under way.
  const letters = await prisma.placementLetter.findMany({
    where: { supervisorId: supervisorProfile.id, endDate: { gte: lettersSince() } },
    include: { clinicalSite: { select: { name: true } }, program: { select: { name: true } }, _count: { select: { students: true } } },
    orderBy: { startDate: "asc" },
  });

  return (
    <main className="pb-12">
      <DashboardHeader title="Pending review" userId={session.user.id} />
      <div className="max-w-3xl px-4 py-8 sm:px-6">
        {/* Ward review and timesheets are in the sidebar; only waiting ward
            cases are worth calling out here. */}
        {isWardEligible && wardPendingCount > 0 && (
          <Link
            href="/supervisor/ward-review"
            className="group mb-4 flex items-center justify-between gap-4 rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 hover:bg-blue-100"
          >
            <span>
              {wardPendingCount} ward case{wardPendingCount === 1 ? "" : "s"} awaiting your review
            </span>
            <span className="shrink-0 font-medium underline-offset-2 group-hover:underline">Ward review</span>
          </Link>
        )}

        <PendingReviewList
          entries={pending.map((entry) => ({
            id: entry.id,
            caseTitle: entry.caseTitle,
            studentName: entry.student.user.name,
            clinicalSiteName: entry.rotation.clinicalSite.name,
            submittedAt: entry.submittedAt,
          }))}
          userId={session.user.id}
        />

        <div>
          <h2 className="mb-3 mt-8 text-sm font-semibold text-gray-700">
            Competency evaluations
          </h2>
          {activeRotations.length === 0 ? (
            <p className="text-sm text-gray-500">No active rotations.</p>
          ) : (
            <ul className="divide-y divide-gray-200 rounded-md border border-gray-200 bg-white">
              {activeRotations.map((rotation) => {
                const evaluation = evaluationByRotation.get(rotation.id);
                const statusLabel = !evaluation
                  ? "No evaluation yet"
                  : evaluation.status === "SUBMITTED"
                    ? "Final"
                    : "Draft";
                return (
                  <li key={rotation.id}>
                    <Link
                      href={`/supervisor/evaluate/${rotation.id}`}
                      className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-gray-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {rotation.student.user.name}
                        </p>
                        <p className="text-xs text-gray-500">{rotation.clinicalSite.name}</p>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-gray-500">
                        {statusLabel}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {letters.length > 0 && (
          <div>
            <h2 className="mb-3 mt-8 text-sm font-semibold text-gray-700">Placement letters</h2>
            <ul className="divide-y divide-gray-200 rounded-md border border-gray-200 bg-white">
              {letters.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900">
                      {l._count.students} {l.program.name} student{l._count.students === 1 ? "" : "s"} · {l.clinicalSite.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {formatDateRange(l.startDate, l.endDate)} · Ref {l.reference}
                    </p>
                  </div>
                  <a
                    href={`/supervisor/letters/${l.id}/pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 text-xs font-medium text-blue-600 hover:underline"
                  >
                    Letter (PDF)
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
