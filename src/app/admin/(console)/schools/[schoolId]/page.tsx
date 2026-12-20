import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { countryName } from "@/lib/countries";
import { ANATOMY_LEARNERS_INSTITUTION_ID, placeLine } from "@/lib/institutions";
import { formatDate } from "@/lib/format-date";
import { AdministratorsSection, ProgrammesSection } from "@/components/school/school-sections";
import Link from "next/link";
import { InvoiceList, INVOICE_ROW_SELECT, toInvoiceRow } from "@/components/billing/invoice-list";
import { EditSchoolForm, SchoolStatusButton } from "../school-forms";

export const metadata: Metadata = { title: "School" };

export default async function PraxxtSchoolPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ created?: string; emailFailed?: string; programCreated?: string }>;
}) {
  await requireRole("SUPER_ADMIN");
  const { schoolId } = await params;
  const flash = await searchParams;
  const school = await prisma.institution.findUnique({ where: { id: schoolId } });
  if (!school || school.id === ANATOMY_LEARNERS_INSTITUTION_ID) notFound();
  const invoices = await prisma.invoice.findMany({
    where: { institutionId: school.id },
    select: INVOICE_ROW_SELECT,
    orderBy: [{ issuedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
  });
  const createdProgram = flash.programCreated
    ? await prisma.program.findFirst({ where: { id: flash.programCreated, institutionId: school.id } })
    : null;

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader back={{ href: "/admin", label: "Schools" }} title={school.name} />
      <div className="mx-auto max-w-3xl space-y-8 px-6 py-8">
        {flash.created && (
          <p
            className={`rounded-md border px-3 py-2 text-sm ${
              flash.emailFailed ? "border-amber-200 bg-amber-50 text-amber-800" : "border-green-200 bg-green-50 text-green-800"
            }`}
          >
            {flash.emailFailed
              ? "School added, but the invitation email couldn't be sent. Use “Resend invitation” below once email is working, or share the temporary password if you set one."
              : "School added, and its administrator has been emailed a sign-in link."}
          </p>
        )}
        {createdProgram && (
          <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
            {createdProgram.name} has been created. Add its clinical coordinator below.
          </p>
        )}

        <section className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-gray-200 bg-white p-4 text-sm">
          <div className="space-y-0.5 text-gray-600">
            <p>
              {placeLine(school.location, countryName(school.country))} · invoiced in {school.currency}
            </p>
            {(school.contactEmail || school.contactPhone) && (
              <p>{[school.contactEmail, school.contactPhone].filter(Boolean).join(" · ")}</p>
            )}
            <p className="text-gray-400">On Praxxt since {formatDate(school.createdAt)}</p>
            {!school.isActive && <p className="font-medium text-red-700">Suspended: nobody at this school can sign in.</p>}
          </div>
          <SchoolStatusButton institutionId={school.id} isActive={school.isActive} name={school.name} />
        </section>
        <EditSchoolForm
          institutionId={school.id}
          initial={{
            name: school.name,
            location: school.location ?? "",
            country: school.country,
            contactEmail: school.contactEmail ?? "",
            contactPhone: school.contactPhone ?? "",
          }}
        />

        <AdministratorsSection schoolId={school.id} institutionId={school.id} />
        <ProgrammesSection schoolId={school.id} newProgramHref={`/admin/schools/${school.id}/programs/new`} />

        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-gray-900">Billing</h2>
            <Link href={`/admin/schools/${school.id}/invoices/new`} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white">
              Generate invoice
            </Link>
          </div>
          <InvoiceList invoices={invoices.map(toInvoiceRow)} href={(id) => `/admin/invoices/${id}`} />
        </section>
      </div>
    </main>
  );
}
