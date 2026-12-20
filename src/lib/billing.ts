// Billing arithmetic, kept free of the database so it can be tested.
// Amounts are integers in minor units (1/100 of the currency).

export const DEFAULT_PRICE_PER_STUDENT = 1000; // GH₵10.00
export const DEFAULT_DUE_DAYS = 30;
export const MAX_TAX_LINES = 4;

export const PAYMENT_METHODS = ["Bank transfer", "Mobile money", "Cheque", "Cash", "Card", "Other"] as const;

export type TaxInput = { name: string; percent: number };
export type TaxLine = TaxInput & { amount: number };

// "10", "10.5", "1,250.00" → minor units; null when it isn't a non-negative amount.
export function parseMoney(input: string): number | null {
  const cleaned = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

// Minor units back to the plain amount a form field shows: 1050 → "10.50".
export function moneyInputValue(minor: number): string {
  return (minor / 100).toFixed(2);
}

export function formatMoney(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-GH", { style: "currency", currency, minimumFractionDigits: 2 }).format(minor / 100);
  } catch {
    return `${currency} ${(minor / 100).toFixed(2)}`;
  }
}

export function computeTotals(quantities: number[], unitPrice: number, taxes: TaxInput[]) {
  const subtotal = quantities.reduce((sum, q) => sum + q * unitPrice, 0);
  const taxLines: TaxLine[] = taxes.map((t) => ({ ...t, amount: Math.round((subtotal * t.percent) / 100) }));
  const taxTotal = taxLines.reduce((sum, t) => sum + t.amount, 0);
  return { subtotal, taxLines, taxTotal, total: subtotal + taxTotal };
}

// The number after the highest one issued this year: PRX-2027-0001, -0002, ...
export function nextInvoiceNumber(year: number, existing: (string | null)[]): string {
  const prefix = `PRX-${year}-`;
  const highest = existing.reduce((max, n) => {
    if (!n?.startsWith(prefix)) return max;
    const seq = Number(n.slice(prefix.length));
    return Number.isInteger(seq) && seq > max ? seq : max;
  }, 0);
  return `${prefix}${String(highest + 1).padStart(4, "0")}`;
}

// A year's subscription from `start`: 1 Feb 2027 → 31 Jan 2028. Dates are UTC days, as
// everywhere in the app (see format-date).
export function yearEnding(start: Date): Date {
  const end = new Date(start);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  end.setUTCDate(end.getUTCDate() - 1);
  return end;
}

export function paymentStatus(total: number, paid: number): "ISSUED" | "PAID" {
  return paid >= total ? "PAID" : "ISSUED";
}

// Tax rows as posted by the invoice form (taxName0/taxPercent0, ...); blank
// rows are skipped. Returns an error message for a half-filled or bad row.
export function readTaxes(get: (key: string) => string): TaxInput[] | string {
  const taxes: TaxInput[] = [];
  for (let i = 0; i < MAX_TAX_LINES; i++) {
    const name = get(`taxName${i}`).trim();
    const percentText = get(`taxPercent${i}`).trim();
    if (!name && !percentText) continue;
    const percent = Number(percentText);
    if (!name) return "Give each tax a name.";
    if (!percentText || !Number.isFinite(percent) || percent <= 0 || percent > 100) {
      return `Enter a percentage between 0 and 100 for ${name}.`;
    }
    taxes.push({ name, percent });
  }
  return taxes;
}

// An <input type="date"> value as a UTC day, or null.
export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

// For PDFs: the built-in PDF fonts can't draw ₵ and some other signs, so
// the currency code is printed instead ("GHS 1,250.00").
export function formatMoneyCode(minor: number, currency: string): string {
  const amount = (minor / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currency} ${amount}`;
}
