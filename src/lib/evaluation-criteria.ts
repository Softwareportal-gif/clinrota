import Groq from "groq-sdk";
import type { DimensionDef, RubricDefinition, ScaleLevel, SubDimensionDef } from "@/lib/discipline-template";

// A coordinator's own evaluation criteria: read from a file they upload (or
// text they paste), turned into a rubric by the AI, checked strictly here,
// shown back to them, and only then saved as the programme's criteria.

const MODEL = "openai/gpt-oss-120b";
export const MAX_CRITERIA_FILE_MB = 4;
// Enough for a long assessment tool; more is almost always appendices.
const MAX_SOURCE_CHARS = 40_000;

const LIMITS = {
  levels: [2, 10],
  sections: [1, 15],
  itemsPerSection: [1, 30],
  items: 120,
  label: 200,
  description: 600,
  hint: 400,
  title: 120,
} as const;

export type CriteriaDraft = { title: string; rubric: RubricDefinition };

export async function pdfText(bytes: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function slug(label: string, taken: Set<string>): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "item";
  let key = base;
  for (let n = 2; taken.has(key); n++) key = `${base}_${n}`;
  taken.add(key);
  return key;
}

// Accepts the AI's answer (or a draft sent back from the browser) and returns
// a rubric the evaluation form and scoring can rely on, or what's wrong.
// Keys are always made here, never taken from the input, so they're unique
// across the whole rubric (ratings are stored per item key).
export function checkCriteria(raw: unknown): CriteriaDraft | { error: string } {
  const input = (raw ?? {}) as Record<string, unknown>;
  const title = clean(input.title, LIMITS.title) || "Uploaded evaluation criteria";

  const rubricIn = (input.rubric ?? input) as Record<string, unknown>;
  const levelsIn = Array.isArray(rubricIn.scaleLevels) ? rubricIn.scaleLevels : [];
  const levels: ScaleLevel[] = [];
  const seenValues = new Set<number>();
  for (const l of levelsIn as Record<string, unknown>[]) {
    const value = Number(l?.value);
    const label = clean(l?.label, 60);
    if (!Number.isInteger(value) || value < 0 || value > 100 || !label || seenValues.has(value)) continue;
    seenValues.add(value);
    levels.push({ value, label });
  }
  levels.sort((a, b) => a.value - b.value);
  if (levels.length < LIMITS.levels[0]) return { error: "No rating scale was found (for example 1 to 4, Poor to Excellent)." };
  if (levels.length > LIMITS.levels[1]) return { error: `The rating scale has more than ${LIMITS.levels[1]} levels.` };
  if (Math.max(...levels.map((l) => l.value)) <= 0) return { error: "The rating scale needs at least one level above 0." };

  const sectionsIn = Array.isArray(rubricIn.dimensions) ? rubricIn.dimensions : [];
  const keys = new Set<string>();
  const sectionKeys = new Set<string>();
  const dimensions: DimensionDef[] = [];
  let itemCount = 0;
  for (const d of sectionsIn as Record<string, unknown>[]) {
    const label = clean(d?.label, LIMITS.label);
    const itemsIn = Array.isArray(d?.subDimensions) ? (d.subDimensions as Record<string, unknown>[]) : [];
    const items: SubDimensionDef[] = [];
    for (const s of itemsIn.slice(0, LIMITS.itemsPerSection[1])) {
      const itemLabel = clean(s?.label, LIMITS.label);
      if (!itemLabel) continue;
      const item: SubDimensionDef = { key: slug(itemLabel, keys), label: itemLabel };
      const description = clean(s?.description, LIMITS.description);
      if (description) item.description = description;
      if (s?.levelHints && typeof s.levelHints === "object") {
        const hints: Record<string, string> = {};
        for (const level of levels) {
          const hint = clean((s.levelHints as Record<string, unknown>)[String(level.value)], LIMITS.hint);
          if (hint) hints[String(level.value)] = hint;
        }
        if (Object.keys(hints).length > 0) item.levelHints = hints;
      }
      items.push(item);
    }
    if (!label || items.length === 0) continue;
    itemCount += items.length;
    const dimension: DimensionDef = { key: slug(label, sectionKeys), label, subDimensions: items };
    const weight = Number(d?.weight);
    if (d?.weight !== undefined && d?.weight !== null && Number.isFinite(weight) && weight > 0 && weight <= 100) dimension.weight = weight;
    dimensions.push(dimension);
  }
  if (dimensions.length < LIMITS.sections[0]) return { error: "No criteria to grade were found." };
  if (dimensions.length > LIMITS.sections[1]) return { error: `There are more than ${LIMITS.sections[1]} sections. Upload just the grading criteria.` };
  if (itemCount > LIMITS.items) return { error: `There are more than ${LIMITS.items} items to grade. Upload just the grading criteria.` };
  // Weights only mean something when every section has one.
  if (!dimensions.every((d) => d.weight !== undefined)) for (const d of dimensions) delete d.weight;

  const rubric: RubricDefinition = { scaleLevels: levels, dimensions };
  const notAssessed = clean(rubricIn.notAssessedLabel, 40);
  if (notAssessed) rubric.notAssessedLabel = notAssessed;
  return { title, rubric };
}

const INSTRUCTIONS = `You turn a clinical training programme's student assessment document into a structured grading rubric that a clinical supervisor fills in for one student at the end of a placement.

Return ONLY a JSON object of this shape:
{
  "title": "short name of the assessment tool",
  "rubric": {
    "scaleLevels": [{ "value": 1, "label": "Unsatisfactory" }, ...],
    "dimensions": [
      {
        "label": "section name",
        "weight": 60,
        "subDimensions": [
          { "label": "what is graded", "description": "optional guidance", "levelHints": { "1": "what level 1 looks like", ... } }
        ]
      }
    ],
    "notAssessedLabel": "Not observed"
  }
}

Rules:
- Use the document's own rating scale, wording and order. Scale values are integers, lowest first (e.g. 1-4 or 0-5). If the document has no scale, use 1 Unsatisfactory, 2 Needs improvement, 3 Satisfactory, 4 Excellent.
- Each graded item becomes one subDimension, grouped under the document's sections. If there are no sections, use one section named "Performance".
- Include "weight" only if the document gives each section a percentage or weight. Include "notAssessedLabel" only if the document offers an option like "Not observed" or "N/A". Include "levelHints" only when the document describes each level for that item.
- Leave out student/supervisor details, signatures, dates, free-text comment boxes and instructions: only things that are rated on the scale.
- Never invent criteria that are not in the document.
- If the document is not an assessment or grading tool, return {"error": "reason"}.`;

export async function readCriteriaWithAI(sourceText: string): Promise<CriteriaDraft | { error: string }> {
  const text = sourceText.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 40) {
    return { error: "No readable text was found. If the PDF is a scanned image, paste the criteria as text instead." };
  }
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return { error: "Reading criteria isn't set up yet. Contact Praxxt support." };

  try {
    const client = new Groq({ apiKey });
    const reply = await client.chat.completions.create({
      model: MODEL,
      // Room for a long rubric; the model's thinking counts towards this too,
      // so keep that short: this is transcription, not reasoning.
      max_tokens: 16000,
      reasoning_effort: "low",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: INSTRUCTIONS },
        { role: "user", content: `Assessment document:\n\n${text.slice(0, MAX_SOURCE_CHARS)}` },
      ],
    });
    const content = reply.choices[0]?.message?.content ?? "";
    const parsed = JSON.parse(content) as Record<string, unknown>;
    if (typeof parsed.error === "string" && !parsed.rubric) {
      return { error: `This doesn't look like grading criteria: ${clean(parsed.error, 200)}` };
    }
    return checkCriteria(parsed);
  } catch (err) {
    console.error("[criteria] AI read failed:", err);
    return { error: "The criteria couldn't be read just now. Try again in a minute." };
  }
}

// Which criteria an evaluation is graded on: the ones fixed on it when it
// was started, else (rows from before that existed) the programme's.
export function evaluationTemplate<T>(evaluation: { disciplineTemplate?: T | null } | null | undefined, programTemplate: T): T {
  return evaluation?.disciplineTemplate ?? programTemplate;
}
