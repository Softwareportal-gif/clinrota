"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";
import { appBaseUrl } from "@/lib/app-url";
import { noticeEmailHtml, sendEmail } from "@/lib/email";
import { coordinatesAny } from "@/lib/coordinator";
import { regulatoryBody } from "@/lib/regulatory-bodies";
import { COUNCIL_DECISIONS, COUNCIL_DECISION_LABEL } from "@/lib/council-decision";
import type { CouncilDecision } from "@/generated/prisma/client";

export type DecisionState = { error?: string; done?: string } | undefined;

// The council's answer on one letter, e.g. registered or queried. The
// student and the programme's coordinators are told.
export async function setCouncilDecision(_prev: DecisionState, formData: FormData): Promise<DecisionState> {
  const { session, profile } = await requireAgency();
  const letterId = String(formData.get("letterId") ?? "");
  const decision = COUNCIL_DECISIONS.find((d) => d === formData.get("decision")) as CouncilDecision | undefined;
  const note = String(formData.get("note") ?? "").trim().slice(0, 500) || null;
  if (!decision) return { error: "Choose a decision." };
  if ((decision === "QUERIED" || decision === "NOT_ACCEPTED") && !note) return { error: "Say what the school needs to know." };

  const letter = await prisma.eligibilityLetter.findFirst({
    where: { id: letterId, regulatoryBody: profile.regulatoryBody, status: "ISSUED" },
    include: {
      student: { include: { user: { select: { id: true, name: true, email: true } } } },
      program: { select: { id: true, name: true } },
    },
  });
  if (!letter) return { error: "That letter can't be decided on." };
  if (letter.councilDecision === decision && letter.councilNote === note) return { done: "No change." };

  await prisma.eligibilityLetter.update({
    where: { id: letter.id },
    data: { councilDecision: decision, councilNote: note, councilDecidedAt: new Date(), councilDecidedById: session.user.id },
  });
  await logAudit({
    actorId: session.user.id,
    action: "AGENCY_DECISION",
    entityType: "EligibilityLetter",
    entityId: letter.id,
    afterData: { from: letter.councilDecision, to: decision, note },
  });

  if (decision !== "PENDING") {
    const body = regulatoryBody(profile.regulatoryBody);
    const council = body?.short ?? "The council";
    const label = COUNCIL_DECISION_LABEL[decision];
    const student = letter.student.user;
    const text = `${council}: ${label}${note ? `. ${note}` : ""}`;
    const coordinators = await prisma.coordinatorProfile.findMany({
      where: { ...coordinatesAny([letter.program.id]), user: { isActive: true } },
      select: { userId: true, user: { select: { name: true, email: true, role: true } } },
    });
    await prisma.notification.createMany({
      data: [
        { userId: student.id, title: `Council decision on your eligibility letter: ${label}` },
        ...coordinators.map((c) => ({ userId: c.userId, title: `${student.name}: ${label}` })),
      ].map((n) => ({ ...n, type: "COUNCIL_DECISION", body: text, relatedEntityType: "EligibilityLetter", relatedEntityId: letter.id })),
    });
    await sendEmail({
      to: student.email,
      subject: `${council} decision on your eligibility letter`,
      html: noticeEmailHtml({
        heading: label,
        greetingName: student.name,
        paragraphs: [
          `${body?.name ?? "The council"} has recorded a decision on your letter of eligibility ${letter.reference} for the ${letter.examination}.`,
          ...(note ? [`Note from the council: ${note}`] : []),
        ],
        button: { label: "Open Praxxt", url: `${appBaseUrl()}/student` },
      }),
    });
    for (const c of coordinators.filter((c) => c.user.role === "ACADEMIC_COORDINATOR" || decision !== "REGISTERED")) {
      await sendEmail({
        to: c.user.email,
        subject: `${council}: ${label} · ${student.name}`,
        html: noticeEmailHtml({
          heading: `${student.name}: ${label}`,
          greetingName: c.user.name,
          paragraphs: [`${body?.name ?? "The council"} recorded this on ${letter.reference} (${letter.examination}).`, ...(note ? [`Note: ${note}`] : [])],
        }),
      });
    }
  }
  revalidatePath(`/agency/letters/${letter.id}`);
  return { done: "Saved. The school and the candidate can see it." };
}

// Opens a new examination sitting schools issue letters for.
export async function addSitting(_prev: DecisionState, formData: FormData): Promise<DecisionState> {
  const { session, profile } = await requireAgency();
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 5 || name.length > 160) return { error: "Name the sitting, e.g. Licensure Examination, May 2027." };
  const exists = await prisma.examinationSitting.findUnique({ where: { regulatoryBody_name: { regulatoryBody: profile.regulatoryBody, name } } });
  if (exists) return { error: "That sitting already exists." };
  const sitting = await prisma.examinationSitting.create({ data: { regulatoryBody: profile.regulatoryBody, name, createdById: session.user.id } });
  await logAudit({ actorId: session.user.id, action: "AGENCY_SITTING_ADDED", entityType: "ExaminationSitting", entityId: sitting.id, afterData: { name } });
  revalidatePath("/agency/sittings");
  return { done: `${name} is open. Schools can now issue letters for it.` };
}

export async function setSittingOpen(sittingId: string, isOpen: boolean): Promise<void> {
  const { session, profile } = await requireAgency();
  const updated = await prisma.examinationSitting.updateMany({ where: { id: sittingId, regulatoryBody: profile.regulatoryBody }, data: { isOpen } });
  if (updated.count === 0) return;
  await logAudit({ actorId: session.user.id, action: isOpen ? "AGENCY_SITTING_OPENED" : "AGENCY_SITTING_CLOSED", entityType: "ExaminationSitting", entityId: sittingId });
  revalidatePath("/agency/sittings");
}
