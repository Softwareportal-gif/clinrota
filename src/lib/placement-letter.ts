// Placement letter references and verification codes, kept free of the
// database so they can be tested.

const SMALL_WORDS = new Set(["of", "and", "the", "for", "in", "at", "&"]);
// Degree words that say nothing about which programme it is.
const DEGREE_WORDS = new Set([
  "bsc", "b.sc", "msc", "m.sc", "ba", "ma", "mbchb", "bpharm", "pharmd", "diploma", "certificate", "degree",
  "higher", "national", "hnd", "post", "basic", "advanced", "programme", "program", "of", "in", "and", "&", "the",
]);

const words = (s: string) => s.split(/[\s/,.-]+/).filter(Boolean);

// "Accra College of Health Sciences" + "BSc Nursing" → "ACHS/NUR".
// "Diploma in Midwifery" → MID; "BSc Physician Assistant Studies" → PAS.
export function defaultReferencePrefix(schoolName: string, programName: string): string {
  const school = words(schoolName)
    .filter((w) => !SMALL_WORDS.has(w.toLowerCase()))
    .map((w) => w[0].toUpperCase())
    .join("")
    .slice(0, 6);
  const programWords = words(programName).filter((w) => !DEGREE_WORDS.has(w.toLowerCase()));
  const program =
    programWords.length === 0
      ? "PRG"
      : programWords.length === 1
        ? programWords[0].slice(0, 3).toUpperCase()
        : programWords.map((w) => w[0].toUpperCase()).join("").slice(0, 5);
  return `${school || "SCH"}/${program}`;
}

// Letters, digits and "/" only, as the prefix sits inside the reference.
export function cleanReferencePrefix(input: string): string | null {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9]+(\/[A-Z0-9]+){0,3}$/.test(cleaned) || cleaned.length > 30) return null;
  return cleaned;
}

// PREFIX/CP/2027/014: the series (CP for clinical placement, EL for
// eligibility), then a number counting up within the programme, series and
// year.
export function nextLetterReference(prefix: string, year: number, existing: string[], series: "CP" | "EL" = "CP"): string {
  const stem = `${prefix}/${series}/${year}/`;
  const highest = existing.reduce((max, ref) => {
    if (!ref.startsWith(stem)) return max;
    const n = Number(ref.slice(stem.length));
    return Number.isInteger(n) && n > max ? n : max;
  }, 0);
  return `${stem}${String(highest + 1).padStart(3, "0")}`;
}

// No 0/O, 1/I/L, so a code read off paper is typed back right.
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

// PX-7K3M-Q9DZ. `randomIndex(n)` returns 0..n-1 (crypto.randomInt in use).
export function generateVerifyCode(randomIndex: (n: number) => number): string {
  const pick = () => CODE_ALPHABET[randomIndex(CODE_ALPHABET.length)];
  const block = () => Array.from({ length: 4 }, pick).join("");
  return `PX-${block()}-${block()}`;
}

// Whatever someone types ("px7k3mq9dz", "PX 7K3M Q9DZ") → "PX-7K3M-Q9DZ",
// or null if it can't be a code.
export function normalizeVerifyCode(input: string): string | null {
  let s = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.startsWith("PX")) s = s.slice(2);
  if (s.length !== 8) return null;
  if ([...s].some((c) => !CODE_ALPHABET.includes(c))) return null;
  return `PX-${s.slice(0, 4)}-${s.slice(4)}`;
}

// "Monday, 1 March 2027", as letters are written.
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function longDate(d: Date, withDay = false): string {
  const text = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return withDay ? `${DAYS[d.getUTCDay()]}, ${text}` : text;
}

// Whole weeks when the period is a round number of them, else days.
export function durationLabel(start: Date, end: Date): string {
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  if (days >= 7 && days % 7 === 0) return `${days / 7} week${days === 7 ? "" : "s"}`;
  if (days >= 13) return `${Math.round(days / 7)} weeks`;
  return `${days} day${days === 1 ? "" : "s"}`;
}
