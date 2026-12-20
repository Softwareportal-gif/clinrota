"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { requireRole } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";
import {
  computeTotals,
  formatMoney,
  nextInvoiceNumber,
  parseDay,
  parseMoney,
  PAYMENT_METHODS,
  paymentStatus,
  readTaxes,
} from "@/lib/billing";
import { amountPaid, billableStudents, loadInvoice } from "@/lib/billing-server";
import { invoiceFileName, renderInvoicePdf } from "@/lib/invoice-pdf";
import { invoiceEmailHtml, sendEmail } from "@/lib/email";
import { formatDate } from "@/lib/format-date";
import { ANATOMY_LEARNERS_INSTITUTION_ID } from "@/lib/institutions";

export type FormState = { error?: string; ok?: string } | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function refresh(invoiceId: string, institutionId: string) {
  revalidatePath(`/admin/invoices/${invoiceId}`);
  revalidatePath(`/admin/schools/${institutionId}`);
  revalidatePath("/admin/billing");
  revalidatePath("/school/billing");
}

// Builds a draft invoice from the generator form. The price per student is
// asked every time; only signed-up students not already billed for an
// overlapping period are charged.
export async function createInvoice(institutionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireRole("SUPER_ADMIN");
  const school = await prisma.institution.findUnique({ where: { id: institutionId } });
  if (!school || school.id === ANATOMY_LEARNERS_INSTITUTION_ID) return { error: "School not found." };

  const text = (key: string) => String(formData.get(key) ?? "");
  const start = parseDay(text("periodStart"));
  const end = parseDay(text("periodEnd"));
  if (!start || !end) return { error: "Enter the billing period." };
  if (end < start) return { error: "The period ends before it starts." };

  const unitPrice = parseMoney(text("unitPrice"));
  if (unitPrice === null || unitPrice === 0) return { error: "Enter the price per student." };

  const programIds = formData.getAll("programId").map(String);
  if (programIds.length === 0) return { error: "Choose at least one programme." };

  const billToName = text("billToName").trim();
  const billToEmail = text("billToEmail").trim().toLowerCase();
  if (!billToName) return { error: "Enter who the invoice is addressed to." };
  if (billToEmail && !EMAIL_RE.test(billToEmail)) return { error: "The billing email isn't valid." };

  const dueText = text("dueDate");
  const dueDate = dueText ? parseDay(dueText) : null;
  if (dueText && !dueDate) return { error: "The due date isn't valid." };

  const taxes = readTaxes(text);
  if (typeof taxes === "string") return { error: taxes };

  const invoiceId = await prisma.$transaction(async (tx) => {
    // Counted again here, inside the transaction, so the draft matches what
    // is billable now rather than when the page was loaded.
    const billing = (await billableStudents(school.id, start, end, tx)).filter(
      (p) => programIds.includes(p.programId) && p.toBill.length > 0
    );
    if (billing.length === 0) return null;
    const totals = computeTotals(
      billing.map((p) => p.toBill.length),
      unitPrice,
      taxes
    );
    const invoice = await tx.invoice.create({
      data: {
        institutionId: school.id,
        currency: school.currency,
        billToName,
        billToEmail: billToEmail || null,
        billToAddress: text("billToAddress").trim() || null,
        periodStart: start,
        periodEnd: end,
        dueDate,
        unitPrice,
        subtotal: totals.subtotal,
        taxes: totals.taxLines,
        taxTotal: totals.taxTotal,
        total: totals.total,
        notes: text("notes").trim() || null,
        createdById: session.user.id,
      },
    });
    for (const p of billing) {
      await tx.invoiceLine.create({
        data: {
          invoiceId: invoice.id,
          programId: p.programId,
          description: `${p.name} — annual subscription`,
          quantity: p.toBill.length,
          unitPrice,
          amount: p.toBill.length * unitPrice,
          students: { create: p.toBill.map((studentId) => ({ studentId })) },
        },
      });
    }
    return invoice.id;
  });
  if (!invoiceId) return { error: "None of the chosen programmes has signed-up students left to bill for this period." };

  await logAudit({ actorId: session.user.id, action: "INVOICE_DRAFTED", entityType: "Invoice", entityId: invoiceId, afterData: { institutionId } });
  redirect(`/admin/invoices/${invoiceId}`);
}

// Gives the draft its number and makes it visible to the school; optionally
// emails it, PDF attached, to the billing address.
export async function issueInvoice(invoiceId: string, sendByEmail: boolean): Promise<{ error?: string; ok?: string }> {
  const session = await requireRole("SUPER_ADMIN");
  const draft = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!draft || draft.status !== "DRAFT") return { error: "Only a draft can be issued." };
  if (sendByEmail && !draft.billToEmail) return { error: "This invoice has no billing email to send it to." };

  const issuedAt = new Date();
  const year = issuedAt.getUTCFullYear();
  let number: string | null = null;
  // Two invoices issued at the same moment could pick the same number; the
  // unique index catches it and the second simply takes the next one.
  for (let attempt = 0; attempt < 5 && !number; attempt++) {
    const existing = await prisma.invoice.findMany({ where: { number: { startsWith: `PRX-${year}-` } }, select: { number: true } });
    const candidate = nextInvoiceNumber(year, existing.map((e) => e.number));
    try {
      const updated = await prisma.invoice.updateMany({
        where: { id: invoiceId, status: "DRAFT" },
        data: { number: candidate, status: "ISSUED", issuedAt },
      });
      if (updated.count === 0) return { error: "This invoice was issued already." };
      number = candidate;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  if (!number) return { error: "Couldn't give the invoice a number. Try again." };
  await logAudit({ actorId: session.user.id, action: "INVOICE_ISSUED", entityType: "Invoice", entityId: invoiceId, afterData: { number } });
  refresh(invoiceId, draft.institutionId);

  if (!sendByEmail) return { ok: `Issued as ${number}.` };
  const invoice = (await loadInvoice(invoiceId))!;
  const sent = await sendEmail({
    to: invoice.billToEmail!,
    subject: `Praxxt invoice ${number}`,
    html: invoiceEmailHtml({
      billToName: invoice.billToName,
      schoolName: invoice.institution.name,
      number,
      total: formatMoney(invoice.total, invoice.currency),
      dueDate: invoice.dueDate ? formatDate(invoice.dueDate) : null,
    }),
    attachments: [{ filename: invoiceFileName(invoice), content: await renderInvoicePdf(invoice) }],
  });
  if (!sent.ok) return { ok: `Issued as ${number}, but the email couldn't be sent. Download the PDF and send it yourself.` };
  await logAudit({ actorId: session.user.id, action: "INVOICE_EMAILED", entityType: "Invoice", entityId: invoiceId, afterData: { to: invoice.billToEmail } });
  return { ok: `Issued as ${number} and emailed to ${invoice.billToEmail}.` };
}

export async function emailInvoice(invoiceId: string): Promise<{ error?: string; ok?: string }> {
  const session = await requireRole("SUPER_ADMIN");
  const invoice = await loadInvoice(invoiceId);
  if (!invoice || invoice.status === "DRAFT" || !invoice.number) return { error: "Issue the invoice first." };
  if (!invoice.billToEmail) return { error: "This invoice has no billing email." };
  const sent = await sendEmail({
    to: invoice.billToEmail,
    subject: `Praxxt invoice ${invoice.number}`,
    html: invoiceEmailHtml({
      billToName: invoice.billToName,
      schoolName: invoice.institution.name,
      number: invoice.number,
      total: formatMoney(invoice.total, invoice.currency),
      dueDate: invoice.dueDate ? formatDate(invoice.dueDate) : null,
    }),
    attachments: [{ filename: invoiceFileName(invoice), content: await renderInvoicePdf(invoice) }],
  });
  if (!sent.ok) return { error: "The email couldn't be sent. Download the PDF and send it yourself." };
  await logAudit({ actorId: session.user.id, action: "INVOICE_EMAILED", entityType: "Invoice", entityId: invoiceId, afterData: { to: invoice.billToEmail } });
  return { ok: `Emailed to ${invoice.billToEmail}.` };
}

export async function recordPayment(invoiceId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireRole("SUPER_ADMIN");
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId }, include: { payments: true } });
  if (!invoice || (invoice.status !== "ISSUED" && invoice.status !== "PAID")) return { error: "Payments go on issued invoices." };

  const amount = parseMoney(String(formData.get("amount") ?? ""));
  if (!amount) return { error: "Enter the amount received." };
  const paidOn = parseDay(String(formData.get("paidOn") ?? ""));
  if (!paidOn) return { error: "Enter the date it was received." };
  const method = String(formData.get("method") ?? "");
  if (!(PAYMENT_METHODS as readonly string[]).includes(method)) return { error: "Choose how it was paid." };
  const reference = String(formData.get("reference") ?? "").trim() || null;

  const paid = amountPaid(invoice) + amount;
  await prisma.$transaction([
    prisma.invoicePayment.create({ data: { invoiceId, amount, paidOn, method, reference, recordedById: session.user.id } }),
    prisma.invoice.update({ where: { id: invoiceId }, data: { status: paymentStatus(invoice.total, paid) } }),
  ]);
  await logAudit({ actorId: session.user.id, action: "INVOICE_PAYMENT_RECORDED", entityType: "Invoice", entityId: invoiceId, afterData: { amount, method, reference } });
  refresh(invoiceId, invoice.institutionId);
  return { ok: `Recorded ${formatMoney(amount, invoice.currency)}.` };
}

// For a payment entered by mistake.
export async function removePayment(paymentId: string): Promise<{ error?: string }> {
  const session = await requireRole("SUPER_ADMIN");
  const payment = await prisma.invoicePayment.findUnique({ where: { id: paymentId }, include: { invoice: { include: { payments: true } } } });
  if (!payment) return { error: "Payment not found." };
  const { invoice } = payment;
  if (invoice.status === "VOID") return { error: "This invoice is void." };
  const remaining = amountPaid(invoice) - payment.amount;
  await prisma.$transaction([
    prisma.invoicePayment.delete({ where: { id: paymentId } }),
    prisma.invoice.update({ where: { id: invoice.id }, data: { status: paymentStatus(invoice.total, remaining) } }),
  ]);
  await logAudit({ actorId: session.user.id, action: "INVOICE_PAYMENT_REMOVED", entityType: "Invoice", entityId: invoice.id, afterData: { amount: payment.amount } });
  refresh(invoice.id, invoice.institutionId);
  return {};
}

// A voided invoice keeps its number (numbers are never reused) but no
// longer counts its students as billed, so they can go on a new one.
export async function voidInvoice(invoiceId: string, reason: string): Promise<{ error?: string }> {
  const session = await requireRole("SUPER_ADMIN");
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId }, include: { payments: true } });
  if (!invoice || invoice.status === "DRAFT" || invoice.status === "VOID") return { error: "Only an issued invoice can be voided." };
  if (invoice.payments.length > 0) return { error: "Remove its payments first: a paid invoice can't be voided." };
  if (!reason.trim()) return { error: "Say why it is being voided." };
  await prisma.invoice.update({ where: { id: invoiceId }, data: { status: "VOID", voidReason: reason.trim() } });
  await logAudit({ actorId: session.user.id, action: "INVOICE_VOIDED", entityType: "Invoice", entityId: invoiceId, afterData: { reason } });
  refresh(invoiceId, invoice.institutionId);
  return {};
}

export async function deleteDraft(invoiceId: string): Promise<{ error?: string }> {
  const session = await requireRole("SUPER_ADMIN");
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.status !== "DRAFT") return { error: "Only a draft can be deleted." };
  await prisma.invoice.delete({ where: { id: invoiceId } });
  await logAudit({ actorId: session.user.id, action: "INVOICE_DRAFT_DELETED", entityType: "Invoice", entityId: invoiceId });
  revalidatePath("/admin/billing");
  redirect(`/admin/schools/${invoice.institutionId}`);
}
