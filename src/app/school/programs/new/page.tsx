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
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader back={{ href: "/school", label: "Programmes" }} title="New programme" />
      <div className="mx-auto max-w-xl space-y-6 px-6 py-8">
        <ProgramForm templates={templates} institutionId={null} />
      </div>
    </main>
  );
}
