import { Prisma, type CouncilDecision } from "@/generated/prisma/client";
import { COUNCIL_DECISIONS, COUNCIL_DECISION_LABEL } from "@/lib/council-decision";
import { prisma } from "@/lib/prisma";

export const COUNCIL_PAGE_SIZE = 50;

export type CouncilFilters = {
  status: "ISSUED" | "REVOKED";
  schoolId: string | null;
  examination: string | null;
  decision: CouncilDecision | null;
  q: string | null;
  page: number;
};

export function readCouncilFilters(params: Record<string, string | string[] | undefined>): CouncilFilters {
  const one = (k: string) => {
    const v = params[k];
    const s = (Array.isArray(v) ? v[0] : v)?.trim();
    return s ? s.slice(0, 120) : null;
  };
  const page = Number(one("page") ?? "1");
  const decision = COUNCIL_DECISIONS.find((d) => d === one("decision")) ?? null;
  return {
    status: one("status") === "REVOKED" ? "REVOKED" : "ISSUED",
    schoolId: one("school"),
    examination: one("exam"),
    decision,
    q: one("q"),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

// The letters a council may see: only those addressed to it, never another
// council's. A school later suspended from Praxxt keeps its issued letters
// visible: they were valid when issued, as /verify also shows.
export function councilLetterWhere(regulatoryBody: string, f: Omit<CouncilFilters, "page">): Prisma.EligibilityLetterWhereInput {
  return {
    regulatoryBody,
    status: f.status,
    ...(f.schoolId ? { program: { institutionId: f.schoolId } } : {}),
    ...(f.examination ? { examination: f.examination } : {}),
    ...(f.decision ? { councilDecision: f.decision } : {}),
    ...(f.q
      ? {
          OR: [
            { reference: { contains: f.q, mode: "insensitive" } },
            { verifyCode: { contains: f.q, mode: "insensitive" } },
            { student: { studentIdNumber: { contains: f.q, mode: "insensitive" } } },
            { student: { user: { name: { contains: f.q, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };
}

export const councilLetterInclude = {
  program: { select: { name: true, institution: { select: { id: true, name: true } } } },
  student: { select: { studentIdNumber: true, user: { select: { name: true } } } },
} satisfies Prisma.EligibilityLetterInclude;

export type CouncilLetter = Prisma.EligibilityLetterGetPayload<{ include: typeof councilLetterInclude }>;

// Schools and examinations that have letters for this council, for the
// filters.
export async function councilFilterOptions(regulatoryBody: string) {
  const [schools, exams] = await Promise.all([
    prisma.institution.findMany({
      where: { programs: { some: { eligibilityLetters: { some: { regulatoryBody } } } } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.eligibilityLetter.groupBy({ by: ["examination"], where: { regulatoryBody }, orderBy: { examination: "asc" } }),
  ]);
  return { schools, examinations: exams.map((e) => e.examination) };
}

// One CSV row per letter; values are quoted and formula-like text is
// neutralised so a spreadsheet can't run it.
export function councilCsv(letters: CouncilLetter[]): string {
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const head = ["Reference", "Verification code", "Status", "Candidate", "Student ID", "School", "Programme", "Examination", "Completed on", "Issued on", "Placements", "Clinical hours", "Approved cases", "Placements before Praxxt", "Hours before Praxxt", "Cases before Praxxt", "Council decision", "Council note"];
  const rows = letters.map((l) => [
    l.reference,
    l.verifyCode,
    l.status === "REVOKED" ? "Revoked" : "Issued",
    l.student.user.name,
    l.student.studentIdNumber,
    l.program.institution.name,
    l.program.name,
    l.examination,
    day(l.completedOn),
    day(l.createdAt),
    l.placements,
    l.clinicalHours,
    l.approvedCases,
    l.priorPlacements,
    l.priorHours,
    l.priorCases,
    COUNCIL_DECISION_LABEL[l.councilDecision],
    l.councilNote ?? "",
  ]);
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
