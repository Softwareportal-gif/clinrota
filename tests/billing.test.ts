import { describe, expect, it } from "vitest";
import {
  computeTotals,
  formatMoney,
  moneyInputValue,
  nextInvoiceNumber,
  parseMoney,
  paymentStatus,
  readTaxes,
  yearEnding,
} from "@/lib/billing";

describe("parseMoney", () => {
  it("reads whole and decimal amounts into minor units", () => {
    expect(parseMoney("10")).toBe(1000);
    expect(parseMoney("10.5")).toBe(1050);
    expect(parseMoney("1,250.05")).toBe(125005);
    expect(parseMoney(" 0 ")).toBe(0);
  });
  it("rejects anything that isn't a plain amount", () => {
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("-5")).toBeNull();
    expect(parseMoney("10.555")).toBeNull();
    expect(parseMoney("ten")).toBeNull();
  });
  it("round-trips through the form value", () => {
    expect(moneyInputValue(1050)).toBe("10.50");
    expect(parseMoney(moneyInputValue(99999))).toBe(99999);
  });
});

describe("computeTotals", () => {
  it("multiplies each line by the price and adds taxes on the subtotal", () => {
    const t = computeTotals([40, 12], 1000, [
      { name: "NHIL", percent: 2.5 },
      { name: "VAT", percent: 15 },
    ]);
    expect(t.subtotal).toBe(52000);
    expect(t.taxLines.map((x) => x.amount)).toEqual([1300, 7800]);
    expect(t.taxTotal).toBe(9100);
    expect(t.total).toBe(61100);
  });
  it("rounds each tax to the nearest minor unit", () => {
    expect(computeTotals([1], 333, [{ name: "X", percent: 2.5 }]).taxLines[0].amount).toBe(8);
  });
});

describe("nextInvoiceNumber", () => {
  it("continues from the highest number of the same year", () => {
    expect(nextInvoiceNumber(2027, [])).toBe("PRX-2027-0001");
    expect(nextInvoiceNumber(2027, ["PRX-2027-0009", "PRX-2027-0002", null, "PRX-2026-0040"])).toBe("PRX-2027-0010");
  });
});

describe("dates and status", () => {
  it("ends a year's subscription the day before the anniversary", () => {
    const end = yearEnding(new Date(Date.UTC(2027, 1, 1)));
    expect([end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()]).toEqual([2028, 0, 31]);
  });
  it("is paid once payments cover the total", () => {
    expect(paymentStatus(1000, 999)).toBe("ISSUED");
    expect(paymentStatus(1000, 1000)).toBe("PAID");
  });
  it("formats in the invoice's currency", () => {
    expect(formatMoney(125005, "GHS")).toMatch(/1,250\.05/);
  });
});

describe("readTaxes", () => {
  const form = (values: Record<string, string>) => (key: string) => values[key] ?? "";
  it("skips blank rows", () => {
    expect(readTaxes(form({ taxName1: "VAT", taxPercent1: "15" }))).toEqual([{ name: "VAT", percent: 15 }]);
  });
  it("rejects half-filled or impossible rows", () => {
    expect(readTaxes(form({ taxPercent0: "5" }))).toBeTypeOf("string");
    expect(readTaxes(form({ taxName0: "VAT" }))).toBeTypeOf("string");
    expect(readTaxes(form({ taxName0: "VAT", taxPercent0: "150" }))).toBeTypeOf("string");
  });
});
