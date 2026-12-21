// @vitest-environment node
// PDF reading runs on the server, so this file runs under Node, not jsdom.
import { describe, expect, it } from "vitest";
// @ts-expect-error pdfkit ships no type definitions; only used here to make a sample PDF.
import PDFDocument from "pdfkit";
import { checkCriteria, pdfText } from "@/lib/evaluation-criteria";

function samplePdf(lines: string[]): Promise<Uint8Array> {
  return new Promise((resolve) => {
    const doc = new PDFDocument();
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    for (const line of lines) doc.text(line);
    doc.end();
  });
}

const GOOD = {
  title: "Ward Practice Assessment",
  rubric: {
    scaleLevels: [
      { value: 4, label: "Excellent" },
      { value: 1, label: "Unsatisfactory" },
      { value: 2, label: "Needs improvement" },
      { value: 3, label: "Satisfactory" },
    ],
    dimensions: [
      {
        label: "Professional conduct",
        weight: 40,
        subDimensions: [
          { label: "Punctuality", levelHints: { "1": "Often late", "4": "Always on time", "9": "ignored" } },
          { label: "Communication with patients", description: "Explains care clearly" },
        ],
      },
      { label: "Clinical skills", weight: 60, subDimensions: [{ label: "Punctuality" }, { label: "" }] },
    ],
    notAssessedLabel: "Not observed",
  },
};

describe("checkCriteria", () => {
  it("keeps the scale in order and makes unique item keys", () => {
    const result = checkCriteria(GOOD);
    if ("error" in result) throw new Error(result.error);
    expect(result.title).toBe("Ward Practice Assessment");
    expect(result.rubric.scaleLevels.map((l) => l.value)).toEqual([1, 2, 3, 4]);
    const keys = result.rubric.dimensions.flatMap((d) => d.subDimensions.map((s) => s.key));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(["punctuality", "communication_with_patients", "punctuality_2"]);
    expect(result.rubric.dimensions[0].subDimensions[0].levelHints).toEqual({ "1": "Often late", "4": "Always on time" });
    expect(result.rubric.dimensions.map((d) => d.weight)).toEqual([40, 60]);
    expect(result.rubric.notAssessedLabel).toBe("Not observed");
  });

  it("drops weights unless every section has one", () => {
    const partial = structuredClone(GOOD);
    delete (partial.rubric.dimensions[1] as { weight?: number }).weight;
    const result = checkCriteria(partial);
    if ("error" in result) throw new Error(result.error);
    expect(result.rubric.dimensions.every((d) => d.weight === undefined)).toBe(true);
  });

  it("ignores keys sent in and refuses criteria with nothing to grade", () => {
    expect(checkCriteria({ rubric: { scaleLevels: GOOD.rubric.scaleLevels, dimensions: [] } })).toEqual({
      error: "No criteria to grade were found.",
    });
    expect("error" in checkCriteria({ rubric: { scaleLevels: [{ value: 1, label: "Only" }], dimensions: GOOD.rubric.dimensions } })).toBe(true);
    expect("error" in checkCriteria("not an object")).toBe(true);
  });
});

describe("pdfText", () => {
  it("reads the text of a PDF", async () => {
    const pdf = await samplePdf(["Clinical Placement Assessment", "Scale: 1 Poor 2 Fair 3 Good 4 Excellent", "Hand hygiene"]);
    const text = await pdfText(pdf);
    expect(text).toContain("Clinical Placement Assessment");
    expect(text).toContain("Hand hygiene");
  });
});
