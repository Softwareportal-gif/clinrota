"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireEligibilityIssuer } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";
import { appBaseUrl } from "@/lib/app-url";
import { eligibilityIssuedEmailHtml, noticeEmailHtml, sendEmail } from "@/lib/email";
import { createEligibilityLetter, programmeReadiness } from "@/lib/eligibility-server";
import { regulatoryBody } from "@/lib/regulatory-bodies";

export type IssueState =
  | { error?: string; done?: string; needsAcknowledgement?: { name: string; issues: string[] }[] }
  | undefined;

// Issues one eligibility letter per chosen student. Students whose clinical
// record has gaps are only issued once the coordinator confirms.
export async function issueEligibilityLetters(_prev: IssueState, formData: FormData): Promise<IssueState> {
  const { session, profile, homePath } = await requireEligibilityIssuer();
  const studentIds = formData.getAll("studentId").map(String);
  // The programme's council, set once by the school administrator.
  const body = regulatoryBody(profile.program.regulatoryBody ?? "");
  const sittingId = String(formData.get("sittingId") ?? "") || null;
  const openSittings = body
    ? await prisma.examinationSitting.findMany({ where: { regulatoryBody: body.code, isOpen: true }, select: { id: true, name: true } })
    : [];
  const sitting = sittingId ? openSittings.find((x) => x.id === sittingId) : undefined;
  const examination = sitting ? sitting.name : String(formData.get("examination") ?? "").trim();
  const completedRaw = String(formData.get("completedOn") ?? "");
  const completedOn = new Date(completedRaw);
  const acknowledged = formData.get("acknowledged") === "on";

  if (studentIds.length === 0) return { error: "Tick the students to issue letters for." };
  if (!body) return { error: "The programme has no licensing council yet. Ask the school administrator to set it." };
  if (openSittings.length > 0 && !sitting) return { error: `Choose the ${body.short} examination sitting.` };
  if (!examination || examination.length > 160) return { error: "Name the examination, e.g. Licensure Examination, May 2027." };
  if (!completedRaw || Number.isNaN(completedOn.getTime())) return { error: "Enter the date the students completed the programme." };

  const all = await programmeReadiness(profile.programId, null, new Date());
  const chosen = all.filter((s) => studentIds.includes(s.id));
  if (chosen.length !== studentIds.length) return { error: "Some of those students aren't in your programme." };

  const existing = await prisma.eligibilityLetter.findMany({
    where: { studentId: { in: studentIds }, regulatoryBody: body.code, status: "ISSUED" },
    select: { studentId: true },
  });
  const already = new Set(existing.map((e) => e.studentId));
  const toIssue = chosen.filter((s) => !already.has(s.id));
  if (toIssue.length === 0) return { error: `Every student ticked already has an issued ${body.short} letter.` };

  const withGaps = toIssue.filter((s) => s.readiness.issues.length > 0);
  if (withGaps.length > 0 && !acknowledged) {
    return { needsAcknowledgement: withGaps.map((s) => ({ name: s.name, issues: s.readiness.issues })) };
  }

  let issued = 0;
  let failed = 0;
  for (const s of toIssue) {
    const made = await createEligibilityLetter({
      issuerProfileId: profile.id,
      studentId: s.id,
      regulatoryBody: body.code,
      examination,
      sittingId: sitting?.id ?? null,
      completedOn,
      readiness: s.readiness,
    });
    if ("error" in made) {
      failed++;
      continue;
    }
    issued++;
    await logAudit({
      actorId: session.user.id,
      action: s.readiness.issues.length > 0 ? "ELIGIBILITY_ISSUED_DESPITE_GAPS" : "ELIGIBILITY_ISSUED",
      entityType: "EligibilityLetter",
      entityId: made.id,
      afterData: { studentId: s.id, regulatoryBody: body.code, examination, gaps: s.readiness.issues },
    });
    const student = await prisma.studentProfile.findUniqueOrThrow({
      where: { id: s.id },
      select: { user: { select: { id: true, name: true, email: true } } },
    });
    await prisma.notification.create({
      data: {
        userId: student.user.id,
        type: "ELIGIBILITY_ISSUED",
        title: "Your eligibility letter has been issued",
        body: `${examination} · ${body.short}`,
        relatedEntityType: "EligibilityLetter",
        relatedEntityId: made.id,
      },
    });
    await sendEmail({
      to: student.user.email,
      subject: `Your eligibility letter for the ${examination}`,
      html: eligibilityIssuedEmailHtml({
        studentName: student.user.name,
        bodyName: body.name,
        examination,
        letterUrl: `${appBaseUrl()}/student/eligibility/${made.id}/pdf`,
      }),
    });
  }

  revalidatePath(homePath);
  const skipped = chosen.length - toIssue.length;
  return {
    done:
      `Issued ${issued} eligibility letter${issued === 1 ? "" : "s"}.` +
      (skipped ? ` ${skipped} already had one.` : "") +
      (failed ? ` ${failed} couldn't be numbered; try those again.` : ""),
  };
}

// Withdraws a letter, e.g. issued in error. /verify then shows it as
// revoked; the student and the council's staff are told.
export async function revokeEligibilityLetter(letterId: string, reason: string): Promise<{ error?: string }> {
  const { session, profile, homePath } = await requireEligibilityIssuer();
  const why = reason.trim();
  if (why.length < 3) return { error: "Say why the letter is being revoked." };
  const updated = await prisma.eligibilityLetter.updateMany({
    where: { id: letterId, programId: profile.programId, status: "ISSUED" },
    data: { status: "REVOKED", revokedAt: new Date(), revokedById: session.user.id, revokeReason: why.slice(0, 300) },
  });
  if (updated.count === 0) return { error: "That letter is already revoked." };
  await logAudit({ actorId: session.user.id, action: "ELIGIBILITY_REVOKED", entityType: "EligibilityLetter", entityId: letterId, afterData: { reason: why } });
  await announceRevocation(letterId, why);
  revalidatePath(homePath);
  return {};
}

async function announceRevocation(letterId: string, reason: string) {
  const letter = await prisma.eligibilityLetter.findUniqueOrThrow({
    where: { id: letterId },
    include: {
      student: { include: { user: { select: { id: true, name: true, email: true } } } },
      program: { include: { institution: { select: { name: true } } } },
    },
  });
  const body = regulatoryBody(letter.regulatoryBody);
  const student = letter.student.user;
  const school = letter.program.institution.name;
  await prisma.notification.create({
    data: {
      userId: student.id,
      type: "ELIGIBILITY_REVOKED",
      title: "Your eligibility letter has been revoked",
      body: `${letter.reference} · ${reason}`,
      relatedEntityType: "EligibilityLetter",
      relatedEntityId: letter.id,
    },
  });
  await sendEmail({
    to: student.email,
    subject: "Your eligibility letter has been revoked",
    html: noticeEmailHtml({
      heading: "Your eligibility letter has been revoked",
      greetingName: student.name,
      paragraphs: [
        `${school} has revoked your letter of eligibility ${letter.reference} for the ${letter.examination}.`,
        `Reason given: ${reason}`,
        "Contact your academic coordinator if you have questions.",
      ],
    }),
  });

  const staff = await prisma.user.findMany({
    where: { role: "AGENCY", isActive: true, agencyProfile: { regulatoryBody: letter.regulatoryBody } },
    select: { id: true, name: true, email: true },
  });
  if (staff.length === 0) return;
  const title = `Letter revoked: ${student.name}`;
  const text = `${school} revoked ${letter.reference} (${letter.examination}). Reason: ${reason}`;
  await prisma.notification.createMany({
    data: staff.map((u) => ({ userId: u.id, type: "ELIGIBILITY_REVOKED", title, body: text, relatedEntityType: "EligibilityLetter", relatedEntityId: letter.id })),
  });
  for (const u of staff) {
    await sendEmail({
      to: u.email,
      subject: `${body?.short ?? "Council"}: eligibility letter revoked by ${school}`,
      html: noticeEmailHtml({
        heading: "An eligibility letter has been revoked",
        greetingName: u.name,
        paragraphs: [text],
        button: { label: "Open the letter", url: `${appBaseUrl()}/agency/letters/${letter.id}` },
      }),
    });
  }
}
