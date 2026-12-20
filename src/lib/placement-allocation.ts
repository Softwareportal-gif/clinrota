// Pure helpers for bulk placement: reading the uploaded student list,
// matching hospital names to clinical sites, and handing out places.
// No database access here, so all of it is unit-tested.

export const MAX_PLACEMENT_ROWS = 2000;
export const MAX_PLACEMENT_FILE_BYTES = 4 * 1024 * 1024; // under the server action body limit
export const MAX_CHOICES = 5;

export type Cell = string | number | boolean | Date | null | undefined;

export type SheetStudentRow = {
  row: number; // 1-based, as the coordinator sees it in Excel
  email: string;
  studentId: string;
  name: string;
  choices: string[]; // hospital names as typed, best first
};

export type SheetParseResult = { rows: SheetStudentRow[]; error?: string };

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function cellText(cell: Cell): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  return String(cell).trim();
}

type ColumnKind = "email" | "studentId" | "name" | "choice" | null;

function columnKind(header: string): ColumnKind {
  const h = norm(header);
  if (!h) return null;
  if (/\be ?mail\b/.test(h)) return "email";
  if (/\b(student ?id|student number|id ?(no|number)|index( ?(no|number))?|matric( ?(no|number))?|reg(istration)? ?(no|number))\b/.test(h)) {
    return "studentId";
  }
  if (/\b(choice|preference|preferred|hospital|site|facility|placement)\b/.test(h)) return "choice";
  if (/\bname\b/.test(h)) return "name";
  return null;
}

// "1st choice", "Choice 2", "Preference 3" → 1, 2, 3; columns without a
// number keep their left-to-right order after the numbered ones.
function choiceOrder(header: string): number | null {
  const m = norm(header).match(/\b(\d)(st|nd|rd|th)?\b/);
  if (m) return Number(m[1]);
  if (/\bfirst\b/i.test(header)) return 1;
  if (/\bsecond\b/i.test(header)) return 2;
  if (/\bthird\b/i.test(header)) return 3;
  return null;
}

// Finds the header row (within the first five rows) and reads every
// student row under it. Accepts the grid from an .xlsx file or a CSV.
export function parsePlacementSheet(grid: Cell[][]): SheetParseResult {
  const headerIndex = grid.slice(0, 5).findIndex((row) => {
    const kinds = row.map((c) => columnKind(cellText(c)));
    return kinds.includes("email") || kinds.includes("studentId");
  });
  if (headerIndex === -1) {
    return { rows: [], error: "Couldn't find the header row. Add a column called Email or Student ID." };
  }
  const headers = grid[headerIndex].map(cellText);
  const kinds = headers.map(columnKind);
  const col = (kind: ColumnKind) => kinds.indexOf(kind);
  const nameCols = kinds.flatMap((k, i) => (k === "name" ? [i] : []));
  const choiceCols = kinds
    .flatMap((k, i) => (k === "choice" ? [i] : []))
    .map((i, pos) => ({ i, order: choiceOrder(headers[i]) ?? 100 + pos }))
    .sort((a, b) => a.order - b.order)
    .slice(0, MAX_CHOICES)
    .map((c) => c.i);

  const body = grid.slice(headerIndex + 1);
  if (body.length > MAX_PLACEMENT_ROWS) {
    return { rows: [], error: `The file has more than ${MAX_PLACEMENT_ROWS} rows. Split it and upload each part.` };
  }

  const rows: SheetStudentRow[] = [];
  body.forEach((cells, i) => {
    const at = (index: number) => (index >= 0 ? cellText(cells[index]) : "");
    const row: SheetStudentRow = {
      row: headerIndex + 2 + i,
      email: at(col("email")).toLowerCase(),
      studentId: at(col("studentId")),
      name: nameCols.map(at).filter(Boolean).join(" "),
      choices: choiceCols.map(at).filter(Boolean),
    };
    if (row.email || row.studentId || row.name || row.choices.length) rows.push(row);
  });
  return { rows };
}

// Words that say what kind of place it is, not which one, so "Korle Bu"
// matches "Korle Bu Teaching Hospital".
const GENERIC_WORDS = new Set(["the", "hospital", "teaching", "regional", "general", "municipal", "district", "clinic", "polyclinic", "of"]);
const coreName = (value: string) =>
  norm(value)
    .split(" ")
    .filter((w) => w && !GENERIC_WORDS.has(w))
    .join(" ");

export type SiteRef = { id: string; name: string };

// The clinical site a typed hospital name means, or null when it matches
// none or more than one.
export function matchSite(typed: string, sites: SiteRef[]): SiteRef | null {
  const t = norm(typed);
  if (!t) return null;
  const exact = sites.filter((s) => norm(s.name) === t);
  if (exact.length === 1) return exact[0];
  const prefix = sites.filter((s) => `${norm(s.name)} `.startsWith(`${t} `));
  if (prefix.length === 1) return prefix[0];
  const core = coreName(typed);
  if (core.length < 3) return null;
  const sameCore = sites.filter((s) => coreName(s.name) === core);
  if (sameCore.length === 1) return sameCore[0];
  const partial = sites.filter((s) => {
    const sc = coreName(s.name);
    return sc.startsWith(core) || (` ${sc} `).includes(` ${core} `);
  });
  return partial.length === 1 ? partial[0] : null;
}

// Deterministic generator, so a batch's draw can be explained afterwards
// (and tested). mulberry32.
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type AllocationStudent = {
  studentId: string;
  choices: string[]; // clinical site ids, best first
  priorityAt: Date; // when their choices were submitted
};

export type Allocation = {
  studentId: string;
  clinicalSiteId: string | null;
  choiceRank: number | null; // 1 = first choice
  drawOrder: number; // 1 = picked first
};

// Students who submitted their choices earlier pick first; a random draw
// orders students who submitted at the same time. Each student gets their
// best choice that still has a place; `capacity` maps a site to its free
// places, and a site missing from it has no limit.
export function allocatePlacements(
  students: AllocationStudent[],
  capacity: Map<string, number>,
  random: () => number
): Allocation[] {
  const withDraw = students.map((s) => ({ s, draw: random() }));
  withDraw.sort((a, b) => a.s.priorityAt.getTime() - b.s.priorityAt.getTime() || a.draw - b.draw);
  const left = new Map(capacity);
  return withDraw.map(({ s }, i) => {
    const rankIndex = s.choices.findIndex((siteId) => !left.has(siteId) || left.get(siteId)! > 0);
    if (rankIndex === -1) return { studentId: s.studentId, clinicalSiteId: null, choiceRank: null, drawOrder: i + 1 };
    const siteId = s.choices[rankIndex];
    if (left.has(siteId)) left.set(siteId, left.get(siteId)! - 1);
    return { studentId: s.studentId, clinicalSiteId: siteId, choiceRank: rankIndex + 1, drawOrder: i + 1 };
  });
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
