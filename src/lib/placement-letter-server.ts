import { randomInt } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { appBaseUrl } from "@/lib/app-url";
import { sendEmail, supervisorLetterEmailHtml } from "@/lib/email";
import { formatDateRange } from "@/lib/format-date";
import { defaultReferencePrefix, generateVerifyCode, nextLetterReference } from "@/lib/placement-letter";

export type LetterResult = { letterId: string } | { error: string };

// Makes one letter for a group of placements: same programme, hospital,
// supervisor and dates, none already on a letter. The signatory is the
// coordinator issuing it, copied in so the letter never changes later.
export async function createPlacementLetter(coordinatorProfileId: string, rotationIds: string[]): Promise<LetterResult> {
  if (rotationIds.length === 0) return { error: "No placements to write a letter for." };
  const coordinator = await prisma.coordinatorProfile.findUniqueOrThrow({
    where: { id: coordinatorProfileId },
    include: { user: true, program: { include: { institution: true } } },
  });
  const rotations = await prisma.rotation.findMany({
    where: { id: { in: rotationIds }, programId: coordinator.programId, status: { not: "CANCELLED" } },
    include: { placementLetterStudent: true },
  });
  if (rotations.length !== rotationIds.length) return { error: "Some of these placements weren't found." };
  if (rotations.some((r) => r.placementLetterStudent)) return { error: "Some of these students already have a letter." };
  const first = rotations[0];
  const sameGroup = rotations.every(
    (r) =>
      r.clinicalSiteId === first.clinicalSiteId &&
      r.supervisorId === first.supervisorId &&
      r.startDate.getTime() === first.startDate.getTime() &&
      r.endDate.getTime() === first.endDate.getTime()
  );
  if (!sameGroup) return { error: "A letter covers one hospital, supervisor and set of dates." };

  const program = coordinator.program;
  const prefix = program.letterRefPrefix ?? defaultReferencePrefix(program.institution.name, program.name);
  const year = new Date().getUTCFullYear();

  // The reference and code are unique; two letters made at the same moment
  // could pick the same next number, so try again with the next one.
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await prisma.placementLetter.findMany({
      where: { reference: { startsWith: `${prefix}/CP/${year}/` } },
      select: { reference: true },
    });
    try {
      const letter = await prisma.placementLetter.create({
        data: {
          programId: program.id,
          clinicalSiteId: first.clinicalSiteId,
          supervisorId: first.supervisorId,
          startDate: first.startDate,
          endDate: first.endDate,
          reference: nextLetterReference(prefix, year, existing.map((e) => e.reference)),
          verifyCode: generateVerifyCode(randomInt),
          issuedById: coordinator.id,
          signatoryName: coordinator.user.name,
          signatoryTitle: coordinator.letterTitle || "Clinical Coordinator",
          signatoryPhone: coordinator.phone,
          signatoryEmail: coordinator.user.email,
          signatureDataUrl: coordinator.signatureDataUrl,
          students: { create: rotations.map((r) => ({ rotationId: r.id })) },
        },
      });
      return { letterId: letter.id };
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  return { error: "Couldn't number the letter. Try again." };
}

// Everything the letter's copies print.
export async function loadPlacementLetter(id: string) {
  const letter = await prisma.placementLetter.findUnique({
    where: { id },
    include: {
      program: { include: { institution: { include: { settings: true } } } },
      clinicalSite: true,
      supervisor: { include: { user: { select: { name: true, email: true } } } },
      students: {
        include: {
          rotation: {
            include: {
              student: { include: { user: { select: { name: true } } } },
              cohort: { select: { name: true } },
              siteDepartment: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  if (!letter) return null;
  // Listed by name, so every copy numbers the students the same way.
  letter.students.sort((a, b) => a.rotation.student.user.name.localeCompare(b.rotation.student.user.name));
  return letter;
}

export type LoadedPlacementLetter = NonNullable<Awaited<ReturnType<typeof loadPlacementLetter>>>;

export function verifyUrl(code: string): string {
  return `${appBaseUrl()}/verify/${code}`;
}

// Emails the supervisor their copy, PDF attached.
export async function emailSupervisorCopy(letterId: string): Promise<boolean> {
  const letter = await loadPlacementLetter(letterId);
  if (!letter) return false;
  // Imported here: the PDF renderer is heavy and only needed for this.
  const { renderPlacementLetterPdf, placementLetterFileName } = await import("@/lib/placement-letter-pdf");
  const pdf = await renderPlacementLetterPdf(letter, { kind: "supervisor" });
  const result = await sendEmail({
    to: letter.supervisor.user.email,
    subject: `Students placed with you: ${letter.clinicalSite.name}, ${formatDateRange(letter.startDate, letter.endDate)}`,
    html: supervisorLetterEmailHtml({
      supervisorName: letter.supervisor.user.name,
      schoolName: letter.program.institution.name,
      programName: letter.program.name,
      siteName: letter.clinicalSite.name,
      dates: formatDateRange(letter.startDate, letter.endDate),
      studentNames: letter.students.map((s) => s.rotation.student.user.name),
      coordinatorName: letter.signatoryName,
      loginUrl: `${appBaseUrl()}/login`,
    }),
    attachments: [{ filename: placementLetterFileName(letter, { kind: "supervisor" }), content: pdf }],
  });
  return result.ok;
}

// Placements (bulk-posted or made one at a time) that share a hospital,
// supervisor and dates with `rotationId` and have no letter yet, it included.
export async function unletteredGroupFor(rotationId: string, programId: string): Promise<string[]> {
  const r = await prisma.rotation.findFirst({ where: { id: rotationId, programId } });
  if (!r) return [];
  const group = await prisma.rotation.findMany({
    where: {
      programId,
      clinicalSiteId: r.clinicalSiteId,
      supervisorId: r.supervisorId,
      startDate: r.startDate,
      endDate: r.endDate,
      status: { not: "CANCELLED" },
      placementLetterStudent: null,
    },
    select: { id: true },
  });
  return group.map((g) => g.id);
}
