import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "New bulk placement" };

export default async function NewPlacementBatchPage() {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);
  const cohorts = await prisma.cohort.findMany({
    where: { programId: coordinatorProfile.programId },
    orderBy: [{ startDate: "desc" }, { name: "asc" }],
    select: { id: true, name: true, academicYear: true },
  });

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader back={{ href: "/coordinator/placements", label: "Bulk placement" }} title="New bulk placement" />
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-2 text-sm text-gray-600">
          <p>
            Upload your student list and Praxxt proposes a hospital for every student from their choices. Nothing is
            sent to students yet: you check the proposals hospital by hospital and post them when you&apos;re happy.
          </p>
          <p className="text-gray-500">
            When a hospital has more requests than places, students who submitted their choices on the portal earlier
            get priority, and a random draw settles the rest.
          </p>
        </div>
        <UploadForm cohorts={cohorts.map((c) => ({ id: c.id, label: `${c.name} · ${c.academicYear}` }))} />
      </div>
    </main>
  );
}
