import type { UnitEvaluationStatus } from "@/generated/prisma/client";

// End-of-period evaluations by a unit's in-charge, who has no account — they
// open a signed link (see unit-evaluation-token.ts). This file has no server
// imports so the browser-side forms can share its constants.

export const REMINDER_AFTER_HOURS = 48;
export const RESEND_COOLDOWN_MINUTES = 10;
export const MAX_PERIOD_DAYS = 31;

const DAY = 24 * 60 * 60 * 1000;

// Links never expire: one keeps working until it's submitted, withdrawn, or
// replaced by a link to a different evaluator. In-charges are busy and may
// come back to it days later.
export function openRequestWhere() {
  return { status: "PENDING" as const };
}

export const STATUS_LABELS: Record<UnitEvaluationStatus, string> = {
  PENDING: "Waiting for evaluator",
  COMPLETED: "Completed",
  CANCELLED: "Withdrawn",
  VOIDED: "Voided by coordinator",
};

export const STATUS_BADGE_CLASSES: Record<UnitEvaluationStatus, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  COMPLETED: "bg-green-100 text-green-700",
  CANCELLED: "bg-gray-100 text-gray-600",
  VOIDED: "bg-red-100 text-red-700",
};

// The short weekly form — deliberately not the program's full rubric, which
// belongs to the main supervisor's final evaluation.
export const UNIT_EVALUATION_ITEMS = [
  { key: "conduct", label: "Professional conduct and punctuality" },
  { key: "knowledge", label: "Clinical knowledge" },
  { key: "skills", label: "Practical clinical skills" },
  { key: "communication", label: "Communication with patients and staff" },
  { key: "safety", label: "Patient safety and infection prevention" },
  { key: "initiative", label: "Initiative and willingness to learn" },
] as const;

export const UNIT_EVALUATION_SCALE = [
  { value: 1, label: "Poor" },
  { value: 2, label: "Below expectations" },
  { value: 3, label: "Meets expectations" },
  { value: 4, label: "Above expectations" },
  { value: 5, label: "Excellent" },
] as const;

export type UnitEvaluationRatings = Record<string, number>;

export function parseRatings(value: unknown): UnitEvaluationRatings {
  if (!value || typeof value !== "object") return {};
  const out: UnitEvaluationRatings = {};
  for (const [key, level] of Object.entries(value as Record<string, unknown>)) {
    if (typeof level === "number") out[key] = level;
  }
  return out;
}

// What the evaluator has filled in so far. Saved as they go, restored when
// they reopen the link. Shared by the browser form and the server, which
// re-checks everything when the evaluation is finally submitted.
export type UnitEvaluationDraft = {
  decisions: Record<string, "approve" | "revise">;
  entryComments: Record<string, string>;
  ratings: Record<string, number>;
  fullName: string;
  rank: string;
  pin: string;
  comments: string;
  lastField: string;
};

const DRAFT_MAX_ENTRIES = 300;

function draftText(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function draftRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

// Keeps only the fields and values the form can produce; anything else in a
// saved draft is dropped.
export function parseDraft(value: unknown): UnitEvaluationDraft | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const decisions: UnitEvaluationDraft["decisions"] = {};
  for (const [id, d] of Object.entries(draftRecord(raw.decisions)).slice(0, DRAFT_MAX_ENTRIES)) {
    if (id.length <= 64 && (d === "approve" || d === "revise")) decisions[id] = d;
  }
  const entryComments: UnitEvaluationDraft["entryComments"] = {};
  for (const [id, c] of Object.entries(draftRecord(raw.entryComments)).slice(0, DRAFT_MAX_ENTRIES)) {
    const text = draftText(c, 2000);
    if (id.length <= 64 && text) entryComments[id] = text;
  }
  const ratings: UnitEvaluationDraft["ratings"] = {};
  const maxLevel = UNIT_EVALUATION_SCALE[UNIT_EVALUATION_SCALE.length - 1].value;
  for (const item of UNIT_EVALUATION_ITEMS) {
    const level = draftRecord(raw.ratings)[item.key];
    if (typeof level === "number" && Number.isInteger(level) && level >= 1 && level <= maxLevel) ratings[item.key] = level;
  }
  const lastField = draftText(raw.lastField, 80);
  return {
    decisions,
    entryComments,
    ratings,
    fullName: draftText(raw.fullName, 100),
    rank: draftText(raw.rank, 100),
    pin: draftText(raw.pin, 30),
    comments: draftText(raw.comments, 4000),
    lastField: /^[A-Za-z0-9_-]*$/.test(lastField) ? lastField : "",
  };
}

export function averageRating(ratings: UnitEvaluationRatings): number | null {
  const values = UNIT_EVALUATION_ITEMS.map((i) => ratings[i.key]).filter((v): v is number => typeof v === "number");
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

// Reasons a completed evaluation is shown to the coordinator for a check.
// None of them blocks the evaluation — they are signals, not proof.
export const FLAG_LABELS: Record<string, string> = {
  SAME_DEVICE_AS_STUDENT: "Submitted from the same device and network the student used to send the request",
  PIN_USED_BY_OTHER_EMAIL: "This licence number was given by an evaluator with a different email",
  NAME_DIFFERS: "The evaluator's name doesn't match the name the student entered",
};

export function normalizePin(pin: string): string {
  return pin.replace(/[\s-]/g, "").toUpperCase();
}

const nameWords = (name: string) =>
  new Set(
    name
      .toLowerCase()
      .replace(/\b(dr|mr|mrs|ms|miss|nurse|sister|sr|rgn|rn)\b\.?/g, " ")
      .split(/[^a-z]+/)
      .filter((w) => w.length > 1)
  );

// True when the two names share no word at all (titles ignored).
export function namesDiffer(a: string, b: string): boolean {
  const wordsA = nameWords(a);
  const wordsB = nameWords(b);
  if (wordsA.size === 0 || wordsB.size === 0) return false;
  for (const w of wordsA) if (wordsB.has(w)) return false;
  return true;
}

export function formatPeriod(start: Date, end: Date): string {
  const fmt = (d: Date, withYear: boolean) =>
    d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(withYear && { year: "numeric" }), timeZone: "UTC" });
  return `${fmt(start, start.getUTCFullYear() !== end.getUTCFullYear())} – ${fmt(end, true)}`;
}

// UTC day bounds, matching how dates from <input type="date"> are stored.
export function dayStart(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
export function dayEnd(d: Date): Date {
  return new Date(dayStart(d).getTime() + DAY - 1);
}
