import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { loadInvoice } from "@/lib/billing-server";
import { invoiceFileName, pdfResponse, renderInvoicePdf } from "@/lib/invoice-pdf";

export const runtime = "nodejs";

// A school administrator's copy of one of their school's issued invoices.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole("SCHOOL_ADMIN");
  const { id } = await params;
  const [me, invoice] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: session.user.id }, select: { institutionId: true } }),
    loadInvoice(id),
  ]);
  if (!invoice || invoice.institutionId !== me.institutionId || invoice.status === "DRAFT") notFound();
  return pdfResponse(await renderInvoicePdf(invoice), invoiceFileName(invoice));
}
