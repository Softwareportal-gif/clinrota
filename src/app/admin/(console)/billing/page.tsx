import type { Metadata } from "next";
import Link from "next/link";
import type { InvoiceStatus } from "@/generated/prisma/client";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { formatMoney } from "@/lib/billing";
import { InvoiceList, INVOICE_ROW_SELECT, toInvoiceRow } from "@/components/billing/invoice-list";

export const metadata: Metadata = { title: "Billing" };

const FILTERS: { key: string; label: string; statuses: InvoiceStatus[] }[] = [
  { key: "unpaid", label: "Unpaid", statuses: ["ISSUED"] },
  { key: "draft", label: "Drafts", statuses: ["DRAFT"] },
  { key: "paid", label: "Paid", statuses: ["PAID"] },
  { key: "void", label: "Void", statuses: ["VOID"] },
  { key: "all", label: "All", statuses: ["DRAFT", "ISSUED", "PAID", "VOID"] },
];

// Every school's invoices. Invoices are generated from a school's page.
export default async function BillingPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireRole("SUPER_ADMIN");
  const { show } = await searchParams;
  const filter = FILTERS.find((f) => f.key === show) ?? FILTERS[0];

  const [invoices, unpaid] = await Promise.all([
    prisma.invoice.findMany({
      where: { status: { in: filter.statuses } },
      select: { ...INVOICE_ROW_SELECT, institution: { select: { name: true } } },
      orderBy: [{ issuedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
    }),
    prisma.invoice.findMany({ where: { status: "ISSUED" }, select: { currency: true, total: true, dueDate: true, payments: { select: { amount: true } } } }),
  ]);

  // Outstanding per currency, since schools in different countries pay in their own.
  const outstanding = new Map<string, { due: number; overdue: number }>();
  const now = new Date();
  for (const inv of unpaid) {
    const balance = inv.total - inv.payments.reduce((s, p) => s + p.amount, 0);
    const o = outstanding.get(inv.currency) ?? { due: 0, overdue: 0 };
    o.due += balance;
    if (inv.dueDate && inv.dueDate < now) o.overdue += balance;
    outstanding.set(inv.currency, o);
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Billing" />
      <div className="mx-auto max-w-4xl space-y-6 px-6 py-8">
        <dl className="grid gap-3 sm:grid-cols-2">
          {outstanding.size === 0 ? (
            <div className="rounded-lg border border-gray-200 bg-white px-4 py-3">
              <dt className="text-xs text-gray-500">Outstanding</dt>
              <dd className="text-2xl font-semibold text-gray-900">Nothing owed</dd>
            </div>
          ) : (
            [...outstanding].map(([currency, o]) => (
              <div key={currency} className="rounded-lg border border-gray-200 bg-white px-4 py-3">
                <dt className="text-xs text-gray-500">Outstanding ({currency})</dt>
                <dd className="text-2xl font-semibold text-gray-900">{formatMoney(o.due, currency)}</dd>
                {o.overdue > 0 && <dd className="text-xs text-red-700">{formatMoney(o.overdue, currency)} overdue</dd>}
              </div>
            ))
          )}
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={`/admin/billing?show=${f.key}`}
                className={`rounded-full px-3 py-1 text-sm ${f.key === filter.key ? "bg-blue-600 text-white" : "bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"}`}
              >
                {f.label}
              </Link>
            ))}
          </nav>
          <p className="text-xs text-gray-500">To bill a school, open it from Schools and choose Generate invoice.</p>
        </div>

        <InvoiceList
          invoices={invoices.map((i) => ({ ...toInvoiceRow(i), schoolName: i.institution.name }))}
          href={(id) => `/admin/invoices/${id}`}
        />
      </div>
    </main>
  );
}
