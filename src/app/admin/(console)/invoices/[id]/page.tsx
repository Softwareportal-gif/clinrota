import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { DashboardHeader } from "@/components/dashboard-header";
import { formatMoney, moneyInputValue, PAYMENT_METHODS, type TaxLine } from "@/lib/billing";
import { amountPaid, loadInvoice } from "@/lib/billing-server";
import { formatDate, formatDateRange, toDateInputValue } from "@/lib/format-date";
import { InvoiceStatusBadge } from "@/components/billing/invoice-status-badge";
import { DraftActions, IssuedActions, PaymentForm, RemovePaymentButton } from "./invoice-actions";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("SUPER_ADMIN");
  const { id } = await params;
  const invoice = await loadInvoice(id);
  if (!invoice) notFound();

  const money = (minor: number) => formatMoney(minor, invoice.currency);
  const paid = amountPaid(invoice);
  const balance = Math.max(invoice.total - paid, 0);
  const taxes = invoice.taxes as TaxLine[];

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader
        back={{ href: `/admin/schools/${invoice.institution.id}`, label: invoice.institution.name }}
        title={invoice.number ? `Invoice ${invoice.number}` : "Draft invoice"}
      />
      <div className="mx-auto max-w-3xl space-y-6 px-6 py-8">
        <section className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-gray-200 bg-white p-5">
          <div className="space-y-1 text-sm text-gray-600">
            <div className="flex items-center gap-2">
              <InvoiceStatusBadge status={invoice.status} />
              {invoice.status === "ISSUED" && invoice.dueDate && invoice.dueDate < new Date() && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Overdue</span>
              )}
            </div>
            <p>
              <span className="font-medium text-gray-900">{invoice.billToName}</span>
              {invoice.billToEmail ? ` · ${invoice.billToEmail}` : ""}
            </p>
            {invoice.billToAddress && <p>{invoice.billToAddress}</p>}
            <p>Period {formatDateRange(invoice.periodStart, invoice.periodEnd)}</p>
            <p>
              {invoice.issuedAt ? `Issued ${formatDate(invoice.issuedAt)}` : `Drafted ${formatDate(invoice.createdAt)} by ${invoice.createdBy.name}`}
              {invoice.dueDate ? ` · due ${formatDate(invoice.dueDate)}` : ""}
            </p>
            {invoice.status === "VOID" && invoice.voidReason && <p className="text-red-700">Voided: {invoice.voidReason}</p>}
          </div>
          <a
            href={`/admin/invoices/${invoice.id}/pdf`}
            target="_blank"
            rel="noopener"
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            View PDF
          </a>
        </section>

        <section className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-2 font-medium">Description</th>
                <th className="px-4 py-2 text-right font-medium">Students</th>
                <th className="px-4 py-2 text-right font-medium">Price each</th>
                <th className="px-4 py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {invoice.lines.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2">{l.description}</td>
                  <td className="px-4 py-2 text-right">{l.quantity}</td>
                  <td className="px-4 py-2 text-right">{money(l.unitPrice)}</td>
                  <td className="px-4 py-2 text-right">{money(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="space-y-1 border-t border-gray-200 px-4 py-3 text-sm">
            <div className="flex justify-between text-gray-600">
              <dt>Subtotal</dt>
              <dd>{money(invoice.subtotal)}</dd>
            </div>
            {taxes.map((t) => (
              <div key={t.name} className="flex justify-between text-gray-600">
                <dt>
                  {t.name} ({t.percent}%)
                </dt>
                <dd>{money(t.amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between font-semibold text-gray-900">
              <dt>Total</dt>
              <dd>{money(invoice.total)}</dd>
            </div>
            {paid > 0 && (
              <div className="flex justify-between text-gray-600">
                <dt>Paid</dt>
                <dd>{money(paid)}</dd>
              </div>
            )}
            {invoice.status !== "VOID" && invoice.status !== "DRAFT" && (
              <div className="flex justify-between font-semibold text-gray-900">
                <dt>Balance due</dt>
                <dd>{money(balance)}</dd>
              </div>
            )}
          </dl>
        </section>

        {invoice.notes && (
          <section className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400">Payment details and notes</p>
            <p className="mt-1 whitespace-pre-line text-gray-700">{invoice.notes}</p>
          </section>
        )}

        {invoice.status === "DRAFT" && <DraftActions invoiceId={invoice.id} hasEmail={!!invoice.billToEmail} />}

        {(invoice.status === "ISSUED" || invoice.status === "PAID") && (
          <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-gray-900">Payments</h2>
            {invoice.payments.length === 0 ? (
              <p className="text-sm text-gray-500">None recorded yet.</p>
            ) : (
              <ul className="divide-y divide-gray-100 text-sm">
                {invoice.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium text-gray-900">{money(p.amount)}</span> · {p.method} · {formatDate(p.paidOn)}
                      {p.reference ? ` · ref ${p.reference}` : ""}
                      <span className="text-gray-400"> · recorded by {p.recordedBy.name}</span>
                    </span>
                    <RemovePaymentButton paymentId={p.id} />
                  </li>
                ))}
              </ul>
            )}
            {balance > 0 && (
              <PaymentForm
                invoiceId={invoice.id}
                currency={invoice.currency}
                defaultAmount={moneyInputValue(balance)}
                today={toDateInputValue(new Date())}
                methods={[...PAYMENT_METHODS]}
              />
            )}
          </section>
        )}

        {(invoice.status === "ISSUED" || invoice.status === "PAID") && (!!invoice.billToEmail || invoice.payments.length === 0) && (
          <IssuedActions invoiceId={invoice.id} hasEmail={!!invoice.billToEmail} canVoid={invoice.payments.length === 0} />
        )}

        <p className="text-center text-xs text-gray-400">
          <Link href="/admin/billing" className="hover:underline">
            All invoices
          </Link>
        </p>
      </div>
    </main>
  );
}
