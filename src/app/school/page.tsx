import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { AdministratorsSection, ProgrammesSection } from "@/components/school/school-sections";
import { ResetTwoStepForm } from "@/components/two-step-reset/reset-two-step-form";

export const metadata: Metadata = { title: "Programmes" };

// A school administrator's home: the school's programmes, each with its
// clinical coordinators, and the school's other administrators.
export default async function SchoolHomePage({ searchParams }: { searchParams: Promise<{ programCreated?: string }> }) {
  const session = await requireRole("SCHOOL_ADMIN");
  const { programCreated } = await searchParams;
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: { institution: { select: { id: true, name: true } } },
  });
  const created = programCreated ? await prisma.program.findFirst({ where: { id: programCreated, institutionId: user.institution.id } }) : null;

  return (
    <main className="pb-12">
      <DashboardHeader title={user.institution.name} />
      <div className="max-w-3xl space-y-8 px-4 py-8 sm:px-6">
        {created && (
          <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
            {created.name} has been created. Now add its clinical coordinator below.
          </p>
        )}
        <p className="text-sm text-gray-600">
          Add each programme your school runs and a clinical coordinator for it. Coordinators bring in the students,
          approve placements and follow their clinical work.
        </p>
        <ProgrammesSection schoolId={user.institution.id} newProgramHref="/school/programs/new" />
        <AdministratorsSection schoolId={user.institution.id} institutionId={null} />
        <ResetTwoStepForm who="anyone at your school: coordinators, supervisors or students" />
      </div>
    </main>
  );
}
