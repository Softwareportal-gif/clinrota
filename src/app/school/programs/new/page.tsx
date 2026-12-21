import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { ProgramForm } from "@/components/school/program-form";

export const metadata: Metadata = { title: "New programme" };

export default async function SchoolNewProgramPage() {
  const session = await requireRole("SCHOOL_ADMIN");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: session.user.id }, select: { institutionId: true } });
  // Praxxt's standard criteria, plus any this school's coordinators uploaded.
  const templates = await prisma.disciplineTemplate.findMany({
    where: { OR: [{ institutionId: null }, { institutionId: user.institutionId }] },
    orderBy: { name: "asc" },
  });
  return (
    <main className="pb-12">
      <DashboardHeader back={{ href: "/school", label: "Programmes" }} title="New programme" />
      <div className="max-w-xl space-y-6 px-4 py-8 sm:px-6">
        <ProgramForm templates={templates} institutionId={null} />
      </div>
    </main>
  );
}
