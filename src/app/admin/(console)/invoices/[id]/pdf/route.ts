import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { loadInvoice } from "@/lib/billing-server";
import { invoiceFileName, pdfResponse, renderInvoicePdf } from "@/lib/invoice-pdf";

// @react-pdf/renderer needs Node APIs.
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireRole("SUPER_ADMIN");
  const { id } = await params;
  const invoice = await loadInvoice(id);
  if (!invoice) notFound();
  return pdfResponse(await renderInvoicePdf(invoice), invoiceFileName(invoice));
}
