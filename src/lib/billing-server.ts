import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { DEFAULT_PRICE_PER_STUDENT, type TaxInput, type TaxLine } from "@/lib/billing";

type Db = Prisma.TransactionClient | typeof prisma;

export type ProgrammeBilling = {
  programId: string;
  name: string;
  signedUp: number;
  alreadyBilled: number;
  // Signed-up students not yet on an invoice for an overlapping period.
  toBill: string[];
};

// Who would be charged for [start, end]: each programme's students who have
// signed in (and whose account is on), less those already on a non-void
// invoice — drafts included, so two drafts can't bill the same student —
// whose period overlaps.
export async function billableStudents(
  institutionId: string,
  start: Date,
  end: Date,
  db: Db = prisma
): Promise<ProgrammeBilling[]> {
  const programs = await db.program.findMany({
    where: { institutionId },
    select: {
      id: true,
      name: true,
      studentProfiles: {
        where: { user: { status: "ACTIVE", isActive: true } },
        select: {
          id: true,
          invoiceLines: {
            where: { line: { invoice: { status: { not: "VOID" }, periodStart: { lte: end }, periodEnd: { gte: start } } } },
            select: { lineId: true },
            take: 1,
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });
  return programs.map((p) => {
    const toBill = p.studentProfiles.filter((s) => s.invoiceLines.length === 0).map((s) => s.id);
    return {
      programId: p.id,
      name: p.name,
      signedUp: p.studentProfiles.length,
      alreadyBilled: p.studentProfiles.length - toBill.length,
      toBill,
    };
  });
}

// What a new invoice for the school starts from: the last one's price,
// taxes, addressee and notes, else the school's own details at GH₵19.99.
export async function invoiceDefaults(institutionId: string) {
  const [school, last] = await Promise.all([
    prisma.institution.findUniqueOrThrow({ where: { id: institutionId }, include: { settings: true } }),
    prisma.invoice.findFirst({ where: { institutionId }, orderBy: { createdAt: "desc" } }),
  ]);
  return {
    unitPrice: last?.unitPrice ?? DEFAULT_PRICE_PER_STUDENT,
    taxes: ((last?.taxes as TaxLine[] | null) ?? []).map(({ name, percent }): TaxInput => ({ name, percent })),
    billToName: last?.billToName ?? school.name,
    billToEmail: last?.billToEmail ?? school.contactEmail ?? "",
    billToAddress: last?.billToAddress ?? school.settings?.address ?? school.location ?? "",
    notes: last?.notes ?? "",
    usedLastInvoice: !!last,
  };
}

export async function loadInvoice(id: string) {
  return prisma.invoice.findUnique({
    where: { id },
    include: {
      institution: { select: { id: true, name: true, currency: true } },
      lines: { orderBy: { description: "asc" } },
      payments: { orderBy: { paidOn: "asc" }, include: { recordedBy: { select: { name: true } } } },
      createdBy: { select: { name: true } },
    },
  });
}

export type LoadedInvoice = NonNullable<Awaited<ReturnType<typeof loadInvoice>>>;

export function amountPaid(invoice: { payments: { amount: number }[] }): number {
  return invoice.payments.reduce((sum, p) => sum + p.amount, 0);
}
