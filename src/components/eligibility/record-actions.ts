"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireProgrammeCoordinator } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";

export type PriorState = { error?: string; done?: string } | undefined;

// Records clinical training a student completed before the school joined
// Praxxt. The coordinator certifies it; it's shown apart on the letter.
export async function savePriorRecord(_prev: PriorState, formData: FormData): Promise<PriorState> {
  const { session, profile } = await requireProgrammeCoordinator();
  const studentId = String(formData.get("studentId") ?? "");
  const student = await prisma.studentProfile.findFirst({ where: { id: studentId, programId: profile.programId } });
  if (!student) return { error: "That student isn't in your programme." };

  const num = (name: string) => {
    const raw = String(formData.get(name) ?? "").trim();
    return raw === "" ? 0 : Number(raw);
  };
  const placements = num("priorPlacements");
  const hours = num("priorHours");
  const cases = num("priorCases");
  const note = String(formData.get("priorNote") ?? "").trim().slice(0, 300) || null;
  for (const [label, v, max] of [
    ["Placements", placements, 50],
    ["Hours", hours, 20000],
    ["Cases", cases, 10000],
  ] as const) {
    if (!Number.isFinite(v) || v < 0 || v > max) return { error: `${label} must be a number between 0 and ${max}.` };
  }
  if (!Number.isInteger(placements) || !Number.isInteger(cases)) return { error: "Placements and cases are whole numbers." };
  const any = placements > 0 || hours > 0 || cases > 0;
  if (any && !note) return { error: "Say where the record comes from, e.g. the paper logbook for 2024–2025." };

  await prisma.studentProfile.update({
    where: { id: student.id },
    data: {
      priorPlacements: placements,
      priorHours: hours,
      priorCases: cases,
      priorNote: any ? note : null,
      priorRecordedById: any ? session.user.id : null,
      priorRecordedAt: any ? new Date() : null,
    },
  });
  await logAudit({
    actorId: session.user.id,
    action: "PRIOR_TRAINING_RECORDED",
    entityType: "StudentProfile",
    entityId: student.id,
    afterData: {
      before: { placements: student.priorPlacements, hours: student.priorHours, cases: student.priorCases, note: student.priorNote },
      after: { placements, hours, cases, note },
    },
  });
  revalidatePath("/academic");
  revalidatePath("/coordinator");
  return { done: any ? "Saved. It counts towards the student's eligibility." : "Cleared." };
}
