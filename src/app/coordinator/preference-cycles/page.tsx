import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { formatDate, formatDateRange } from "@/lib/format-date";
import { isCycleLocked } from "@/lib/preference-cycle";
import { CloseCycleButton, ProposeButton } from "./cycle-buttons";

export const metadata: Metadata = { title: "Placement periods" };

const STEPS = [
  "Open a placement period for a level. Its students are emailed, and choose hospitals under My placements.",
  "When the deadline passes (or you close it), propose placements from their choices.",
  "Check the proposals hospital by hospital and post them.",
  "Posting makes each group's placement letter: students and the supervisor get their copies.",
];

export default async function PlacementPeriodsPage() {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);
  const cycles = await prisma.preferenceCycle.findMany({
    where: { cohort: { programId: coordinatorProfile.programId } },
    include: {
      cohort: { select: { id: true, name: true, _count: { select: { studentProfiles: true } } } },
      _count: { select: { submissions: true } },
      batches: { select: { id: true, createdAt: true }, orderBy: { createdAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
  });
  // A period opens for a level, so students with no level never see one.
  const withoutLevel = await prisma.studentProfile.count({
    where: { programId: coordinatorProfile.programId, cohortId: null, user: { isActive: true, status: "ACTIVE" } },
  });

  return (
    <main className="pb-12">
      <DashboardHeader
        title="Placement periods"
        actions={
          <Link href="/coordinator/preference-cycles/new" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            Open a placement period
          </Link>
        }
      />
      <div className="max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <ol className="max-w-2xl list-decimal space-y-0.5 pl-5 text-sm text-gray-600">
          {STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>

        {withoutLevel > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p className="font-medium">
              {withoutLevel} active student{withoutLevel === 1 ? " has" : "s have"} no level
            </p>
            <p className="mt-0.5">
              They won&apos;t see any placement period until they&apos;re added to one.{" "}
              <Link href="/coordinator/students" className="font-medium underline underline-offset-2">
                Open Students
              </Link>{" "}
              to set their level.
            </p>
          </div>
        )}

        {cycles.length === 0 ? (
          <p className="text-sm text-gray-500">No placement periods yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {cycles.map((c) => {
              const locked = isCycleLocked(c);
              const batch = c.batches[0];
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900">
                      {c.cohort.name}
                      {c.placementStart && c.placementEnd && (
                        <span className="font-normal text-gray-500"> · placement {formatDateRange(c.placementStart, c.placementEnd)}</span>
                      )}
                    </p>
                    <p className="text-xs text-gray-500">
                      {c._count.submissions} of {c.cohort._count.studentProfiles} students submitted ·{" "}
                      {locked ? `closed ${formatDate(c.lockedAt ?? c.submissionDeadline)}` : `choices due ${formatDate(c.submissionDeadline)}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!locked && (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">Open</span>
                    )}
                    {!locked && <CloseCycleButton cycleId={c.id} />}
                    {batch && (
                      <Link href={`/coordinator/placements/${batch.id}`} className="text-xs font-medium text-blue-600 hover:underline">
                        Check and post placements
                      </Link>
                    )}
                    {locked && !batch && c.placementStart && c.placementEnd && (
                      <ProposeButton cycleId={c.id} cohortId={c.cohort.id} start={c.placementStart} end={c.placementEnd} />
                    )}
                    {locked && !batch && !(c.placementStart && c.placementEnd) && (
                      <Link href="/coordinator/placements/new" className="text-xs font-medium text-blue-600 hover:underline">
                        Place from Bulk placement
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
