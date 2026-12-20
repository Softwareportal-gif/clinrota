import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { formatDate, formatDateRange } from "@/lib/format-date";

export const metadata: Metadata = { title: "Bulk placement" };

export default async function PlacementBatchesPage() {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);
  const batches = await prisma.placementBatch.findMany({
    where: { programId: coordinatorProfile.programId },
    include: { proposals: { select: { status: true, clinicalSiteId: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Bulk placement" />
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-sm text-gray-600">
            Place a whole class at once from an Excel list or their portal preferences. You check the proposals
            hospital by hospital, then post them; students are emailed when you post.
          </p>
          <Link href="/coordinator/placements/new" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            + New bulk placement
          </Link>
        </div>

        {batches.length === 0 ? (
          <p className="text-sm text-gray-500">No bulk placements yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {batches.map((b) => {
              const proposed = b.proposals.filter((p) => p.status === "PROPOSED");
              const posted = b.proposals.filter((p) => p.status === "POSTED").length;
              const unplaced = proposed.filter((p) => !p.clinicalSiteId).length;
              return (
                <li key={b.id}>
                  <Link href={`/coordinator/placements/${b.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-900">{b.fileName}</p>
                      <p className="truncate text-xs text-gray-500">
                        {formatDateRange(b.startDate, b.endDate)} · uploaded {formatDate(b.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap justify-end gap-1.5 text-xs">
                      {proposed.length > 0 && (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 font-medium text-blue-700">{proposed.length} to post</span>
                      )}
                      {unplaced > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700">{unplaced} not placed</span>}
                      {posted > 0 && <span className="rounded-full bg-green-100 px-2 py-0.5 text-green-700">{posted} posted</span>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
