import type { InvoiceStatus } from "@/generated/prisma/client";

const STYLE: Record<InvoiceStatus, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-gray-100 text-gray-700" },
  ISSUED: { label: "Unpaid", className: "bg-amber-100 text-amber-800" },
  PAID: { label: "Paid", className: "bg-green-100 text-green-800" },
  VOID: { label: "Void", className: "bg-red-100 text-red-700" },
};

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const s = STYLE[status];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.className}`}>{s.label}</span>;
}
