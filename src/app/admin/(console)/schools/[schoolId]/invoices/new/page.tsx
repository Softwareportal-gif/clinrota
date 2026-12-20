import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { ANATOMY_LEARNERS_INSTITUTION_ID } from "@/lib/institutions";
import { moneyInputValue, parseDay, yearEnding, DEFAULT_DUE_DAYS } from "@/lib/billing";
import { billableStudents, invoiceDefaults } from "@/lib/billing-server";
import { toDateInputValue, formatDateRange } from "@/lib/format-date";
import { InvoiceGenerator } from "./invoice-generator";

export const metadata: Metadata = { title: "Generate invoice" };

const DAY = 24 * 60 * 60 * 1000;

export default async function GenerateInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ start?: string; end?: string }>;
}) {
  await requireRole("SUPER_ADMIN");
  const { schoolId } = await params;
  const query = await searchParams;
  const school = await prisma.institution.findUnique({ where: { id: schoolId } });
  if (!school || school.id === ANATOMY_LEARNERS_INSTITUTION_ID) notFound();

  const today = parseDay(toDateInputValue(new Date()))!;
  const start = parseDay(query.start ?? "") ?? today;
  const requestedEnd = parseDay(query.end ?? "");
  const end = requestedEnd && requestedEnd >= start ? requestedEnd : yearEnding(start);

  const [programmes, defaults] = await Promise.all([billableStudents(school.id, start, end), invoiceDefaults(school.id)]);

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader back={{ href: `/admin/schools/${school.id}`, label: school.name }} title="Generate invoice" />
      <div className="mx-auto max-w-3xl space-y-6 px-6 py-8">
        {/* Changing the period reloads the counts for it. */}
        <form className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-4">
          <div>
            <label htmlFor="start" className="block text-sm font-medium text-gray-700">Period from</label>
            <input id="start" name="start" type="date" defaultValue={toDateInputValue(start)} className="mt-1 rounded-md border border-gray-300 px-3 py-2" />
          </div>
          <div>
            <label htmlFor="end" className="block text-sm font-medium text-gray-700">to</label>
            <input id="end" name="end" type="date" defaultValue={toDateInputValue(end)} className="mt-1 rounded-md border border-gray-300 px-3 py-2" />
          </div>
          <button type="submit" className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            Update counts
          </button>
          <p className="basis-full text-xs text-gray-500">
            Only students who have signed up are billed, and anyone already on an invoice for an overlapping period is left out.
          </p>
        </form>

        <InvoiceGenerator
          key={`${toDateInputValue(start)}-${toDateInputValue(end)}`}
          institutionId={school.id}
          currency={school.currency}
          periodStart={toDateInputValue(start)}
          periodEnd={toDateInputValue(end)}
          periodLabel={formatDateRange(start, end)}
          programmes={programmes.map((p) => ({ id: p.programId, name: p.name, signedUp: p.signedUp, alreadyBilled: p.alreadyBilled, toBill: p.toBill.length }))}
          defaults={{
            unitPrice: moneyInputValue(defaults.unitPrice),
            usedLastInvoice: defaults.usedLastInvoice,
            taxes: defaults.taxes,
            billToName: defaults.billToName,
            billToEmail: defaults.billToEmail,
            billToAddress: defaults.billToAddress,
            notes: defaults.notes,
            dueDate: toDateInputValue(new Date(today.getTime() + DEFAULT_DUE_DAYS * DAY)),
          }}
        />
      </div>
    </main>
  );
}
