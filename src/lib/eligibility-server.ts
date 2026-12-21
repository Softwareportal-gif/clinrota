import { randomInt } from "node:crypto";
import { Prisma, type CouncilDecision } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { assessReadiness, type Readiness } from "@/lib/eligibility";
import { defaultReferencePrefix, generateVerifyCode, nextLetterReference } from "@/lib/placement-letter";

export type StudentReadiness = {
  id: string;
  name: string;
  studentIdNumber: string;
  cohortName: string | null;
  readiness: Readiness;
  letter: {
    id: string;
    reference: string;
    regulatoryBody: string;
    createdAt: Date;
    councilDecision: CouncilDecision;
    councilNote: string | null;
  } | null;
};

// "none" picks the students not yet placed in a level.
export type LevelFilter = string | "none" | null;

// Every student in a programme (or one level of it), with their clinical
// record against the programme's requirements and their current letter.
export async function programmeReadiness(programId: string, level: LevelFilter, today: Date): Promise<StudentReadiness[]> {
  return readinessWhere(
    { programId, ...(level === "none" ? { cohortId: null } : level ? { cohortId: level } : {}), user: { isActive: true } },
    today
  );
}

export async function studentReadiness(studentId: string, today: Date): Promise<StudentReadiness | null> {
  const [one] = await readinessWhere({ id: studentId }, today);
  return one ?? null;
}

async function readinessWhere(where: Prisma.StudentProfileWhereInput, today: Date): Promise<StudentReadiness[]> {
  const students = await prisma.studentProfile.findMany({
    where,
    include: {
      user: { select: { name: true } },
      cohort: { select: { name: true } },
      program: { select: { defaultMinHours: true, defaultMinCases: true, totalMinHours: true, totalMinCases: true } },
      rotations: {
        where: { status: { not: "CANCELLED" } },
        select: {
          id: true,
          endDate: true,
          minHoursOverride: true,
          minCasesOverride: true,
          competencyEvaluations: { where: { status: "SUBMITTED" }, select: { id: true } },
        },
      },
      eligibilityLetters: {
        where: { status: "ISSUED" },
        select: { id: true, reference: true, regulatoryBody: true, createdAt: true, councilDecision: true, councilNote: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { user: { name: "asc" } },
  });

  const rotationIds = students.flatMap((s) => s.rotations.map((r) => r.id));
  const [hours, cases] = await Promise.all([
    prisma.timesheetEntry.groupBy({ by: ["rotationId"], where: { rotationId: { in: rotationIds }, status: "APPROVED" }, _sum: { hours: true } }),
    prisma.logEntry.groupBy({ by: ["rotationId"], where: { rotationId: { in: rotationIds }, status: "APPROVED" }, _count: { _all: true } }),
  ]);
  const hoursBy = new Map(hours.map((h) => [h.rotationId, h._sum.hours ?? 0]));
  const casesBy = new Map(cases.map((c) => [c.rotationId, c._count._all]));

  return students.map((s) => ({
    id: s.id,
    name: s.user.name,
    studentIdNumber: s.studentIdNumber,
    cohortName: s.cohort?.name ?? null,
    readiness: assessReadiness(
      s.rotations.map((r) => ({
        endDate: r.endDate,
        requiredHours: r.minHoursOverride ?? s.program.defaultMinHours,
        requiredCases: r.minCasesOverride ?? s.program.defaultMinCases,
        hours: hoursBy.get(r.id) ?? 0,
        cases: casesBy.get(r.id) ?? 0,
        evaluated: r.competencyEvaluations.length > 0,
      })),
      today,
      { placements: s.priorPlacements, hours: s.priorHours, cases: s.priorCases },
      { minHours: s.program.totalMinHours, minCases: s.program.totalMinCases }
    ),
    letter: s.eligibilityLetters[0] ?? null,
  }));
}

// A verification code not used by any letter, placement or eligibility.
async function freshVerifyCode(): Promise<string> {
  for (;;) {
    const code = generateVerifyCode(randomInt);
    const [a, b] = await Promise.all([
      prisma.placementLetter.findUnique({ where: { verifyCode: code }, select: { id: true } }),
      prisma.eligibilityLetter.findUnique({ where: { verifyCode: code }, select: { id: true } }),
    ]);
    if (!a && !b) return code;
  }
}

export type IssueInput = {
  issuerProfileId: string;
  studentId: string;
  regulatoryBody: string;
  examination: string;
  sittingId: string | null;
  completedOn: Date;
  readiness: Readiness;
};

// One student's letter, numbered in the programme's EL series. The
// signatory and clinical record are copied in.
export async function createEligibilityLetter(input: IssueInput): Promise<{ id: string } | { error: string }> {
  const issuer = await prisma.coordinatorProfile.findUniqueOrThrow({
    where: { id: input.issuerProfileId },
    include: { user: true, program: { include: { institution: true } } },
  });
  const program = issuer.program;
  const prefix = program.letterRefPrefix ?? defaultReferencePrefix(program.institution.name, program.name);
  const year = new Date().getUTCFullYear();
  const title = issuer.letterTitle || (issuer.user.role === "ACADEMIC_COORDINATOR" ? "Academic Coordinator" : "Clinical Coordinator");

  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await prisma.eligibilityLetter.findMany({
      where: { reference: { startsWith: `${prefix}/EL/${year}/` } },
      select: { reference: true },
    });
    try {
      const letter = await prisma.eligibilityLetter.create({
        data: {
          studentId: input.studentId,
          programId: program.id,
          regulatoryBody: input.regulatoryBody,
          examination: input.examination,
          sittingId: input.sittingId,
          completedOn: input.completedOn,
          reference: nextLetterReference(prefix, year, existing.map((e) => e.reference), "EL"),
          verifyCode: await freshVerifyCode(),
          // On Praxxt; the school-certified earlier record is kept apart.
          placements: input.readiness.placements - input.readiness.prior.placements,
          clinicalHours: input.readiness.hours - input.readiness.prior.hours,
          approvedCases: input.readiness.cases - input.readiness.prior.cases,
          priorPlacements: input.readiness.prior.placements,
          priorHours: input.readiness.prior.hours,
          priorCases: input.readiness.prior.cases,
          issuedById: issuer.id,
          signatoryName: issuer.user.name,
          signatoryTitle: title,
          signatoryPhone: issuer.phone,
          signatoryEmail: issuer.user.email,
          signatureDataUrl: issuer.signatureDataUrl,
        },
      });
      return { id: letter.id };
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  return { error: "Couldn't number the letter. Try again." };
}

export async function loadEligibilityLetter(id: string) {
  return prisma.eligibilityLetter.findUnique({
    where: { id },
    include: {
      program: { include: { institution: { include: { settings: true } } } },
      student: { include: { user: { select: { name: true } }, cohort: { select: { name: true, academicYear: true } } } },
    },
  });
}

export type LoadedEligibilityLetter = NonNullable<Awaited<ReturnType<typeof loadEligibilityLetter>>>;
