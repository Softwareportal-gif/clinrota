import Link from "next/link";
import type { InvoiceStatus } from "@/generated/prisma/client";
import { formatMoney } from "@/lib/billing";
import { formatDate, formatDateRange } from "@/lib/format-date";
import { InvoiceStatusBadge } from "./invoice-status-badge";

export type InvoiceRow = {
  id: string;
  number: string | null;
  status: InvoiceStatus;
  currency: string;
  total: number;
  paid: number;
  billToName: string;
  periodStart: Date;
  periodEnd: Date;
  issuedAt: Date | null;
  dueDate: Date | null;
  createdAt: Date;
  schoolName?: string;
};

// `href` gives each row's link: the invoice page for Praxxt, the PDF for a school.
export function InvoiceList({ invoices, href, external }: { invoices: InvoiceRow[]; href: (id: string) => string; external?: boolean }) {
  if (invoices.length === 0) {
    return <p className="rounded-md border border-dashed border-gray-300 bg-white px-4 py-6 text-center text-sm text-gray-500">No invoices yet.</p>;
  }
  const now = new Date();
  return (
    <ul className="divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200 bg-white">
      {invoices.map((inv) => {
        const overdue = inv.status === "ISSUED" && inv.dueDate && inv.dueDate < now;
        const body = (
          <>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-gray-900">
                {inv.number ?? "Draft"} · {inv.schoolName ? `${inv.schoolName} · ` : ""}
                {inv.billToName}
              </p>
              <p className="truncate text-xs text-gray-500">
                {formatDateRange(inv.periodStart, inv.periodEnd)} · {inv.issuedAt ? `issued ${formatDate(inv.issuedAt)}` : `drafted ${formatDate(inv.createdAt)}`}
                {inv.dueDate && inv.status === "ISSUED" ? ` · due ${formatDate(inv.dueDate)}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {overdue && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Overdue</span>}
              <InvoiceStatusBadge status={inv.status} />
              <span className="w-28 text-right text-sm font-medium text-gray-900">{formatMoney(inv.total, inv.currency)}</span>
            </div>
          </>
        );
        const className = "flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50";
        return (
          <li key={inv.id}>
            {external ? (
              <a href={href(inv.id)} target="_blank" rel="noopener" className={className}>
                {body}
              </a>
            ) : (
              <Link href={href(inv.id)} className={className}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export const INVOICE_ROW_SELECT = {
  id: true,
  number: true,
  status: true,
  currency: true,
  total: true,
  billToName: true,
  periodStart: true,
  periodEnd: true,
  issuedAt: true,
  dueDate: true,
  createdAt: true,
  payments: { select: { amount: true } },
} as const;

export function toInvoiceRow<T extends { payments: { amount: number }[] }>(inv: T) {
  const { payments, ...rest } = inv;
  return { ...rest, paid: payments.reduce((s, p) => s + p.amount, 0) };
}
