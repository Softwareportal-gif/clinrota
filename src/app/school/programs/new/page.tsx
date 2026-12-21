import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { ProgramForm } from "@/components/school/program-form";

export const metadata: Metadata = { title: "New programme" };

export default async function SchoolNewProgramPage() {
  await requireRole("SCHOOL_ADMIN");
  const templates = await prisma.disciplineTemplate.findMany({ orderBy: { name: "asc" } });
  return (
    <main className="pb-12">
      <DashboardHeader back={{ href: "/school", label: "Programmes" }} title="New programme" />
      <div className="max-w-xl space-y-6 px-4 py-8 sm:px-6">
        <ProgramForm templates={templates} institutionId={null} />
      </div>
    </main>
  );
}
