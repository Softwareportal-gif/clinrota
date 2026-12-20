import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { formatMoney } from "@/lib/billing";
import { InvoiceList, INVOICE_ROW_SELECT, toInvoiceRow } from "@/components/billing/invoice-list";

export const metadata: Metadata = { title: "Billing" };

// The school's Praxxt invoices (drafts stay with Praxxt until issued).
export default async function SchoolBillingPage() {
  const session = await requireRole("SCHOOL_ADMIN");
  const me = await prisma.user.findUniqueOrThrow({ where: { id: session.user.id }, select: { institutionId: true } });
  const invoices = (
    await prisma.invoice.findMany({
      where: { institutionId: me.institutionId, status: { not: "DRAFT" } },
      select: INVOICE_ROW_SELECT,
      orderBy: { issuedAt: "desc" },
    })
  ).map(toInvoiceRow);

  const owed = new Map<string, number>();
  for (const inv of invoices) {
    if (inv.status === "ISSUED") owed.set(inv.currency, (owed.get(inv.currency) ?? 0) + inv.total - inv.paid);
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Billing" />
      <div className="mx-auto max-w-3xl space-y-6 px-6 py-8">
        <p className="text-sm text-gray-600">
          Praxxt is billed yearly for each student who has signed up. Open an invoice to download it.
          {owed.size > 0 && (
            <span className="font-medium text-gray-900">
              {" "}Outstanding: {[...owed].map(([c, v]) => formatMoney(v, c)).join(", ")}.
            </span>
          )}
        </p>
        <InvoiceList invoices={invoices} href={(id) => `/school/billing/${id}/pdf`} external />
        <p className="text-xs text-gray-500">Questions about an invoice? Write to hello@praxxt.com.</p>
      </div>
    </main>
  );
}
