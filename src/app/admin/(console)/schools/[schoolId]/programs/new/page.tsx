import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { ProgramForm } from "@/components/school/program-form";
import { isNonSchool } from "@/lib/institutions";

export const metadata: Metadata = { title: "New programme" };

// Praxxt adding a programme on a school's behalf, e.g. while setting it up.
export default async function PraxxtNewProgramPage({ params }: { params: Promise<{ schoolId: string }> }) {
  await requireRole("SUPER_ADMIN");
  const { schoolId } = await params;
  const [school, templates] = await Promise.all([
    prisma.institution.findUnique({ where: { id: schoolId } }),
    prisma.disciplineTemplate.findMany({ orderBy: { name: "asc" } }),
  ]);
  if (!school || isNonSchool(school.id)) notFound();
  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader back={{ href: `/admin/schools/${school.id}`, label: school.name }} title="New programme" />
      <div className="mx-auto max-w-xl space-y-6 px-6 py-8">
        <ProgramForm templates={templates} institutionId={school.id} />
      </div>
    </main>
  );
}
