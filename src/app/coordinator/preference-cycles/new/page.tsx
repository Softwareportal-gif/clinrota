import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { CycleForm } from "./cycle-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Open a placement period" };

export default async function NewPreferenceCyclePage() {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);

  const cohorts = await prisma.cohort.findMany({
    where: { programId: coordinatorProfile.programId },
    orderBy: { startDate: "desc" },
  });

  return (
    <main className="pb-12">
      <DashboardHeader back={{ href: "/coordinator/preference-cycles", label: "Placement periods" }} title="Open a placement period" />
      <div className="max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <p className="text-sm text-gray-500">
          Students in the level rank the hospitals they&apos;d like under My placements (and on their dashboard) until the deadline. Students without a level won&apos;t see it. Then you propose
          placements from their choices, check them and post them. Each group&apos;s placement letter is made when you post it.
        </p>
        {cohorts.length === 0 ? (
          <p className="text-sm text-gray-500">No cohorts in your program yet.</p>
        ) : (
          <CycleForm cohorts={cohorts.map((c) => ({ id: c.id, label: `${c.name} · ${c.academicYear} ${c.term}` }))} />
        )}
      </div>
    </main>
  );
}
