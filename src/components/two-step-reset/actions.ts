"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit-log";
import type { Role } from "@/generated/prisma/client";

export type ResetState = { error?: string; done?: string } | undefined;

// Who may reset whose two-step sign-in, for someone who lost their phone
// and their backup codes: Praxxt staff anyone's; a school administrator
// anyone's at their school; a coordinator their school's students'.
// (Clinical supervisors don't use two-step sign-in.) Nobody resets their
// own, since that would skip the second step.
const COORDINATOR_TARGETS: readonly Role[] = ["STUDENT"];

function mayReset(actor: { id: string; role: Role; institutionId: string }, target: { id: string; role: Role; institutionId: string }) {
  if (actor.id === target.id) return false;
  if (actor.role === "SUPER_ADMIN") return true;
  if (target.institutionId !== actor.institutionId || target.role === "SUPER_ADMIN") return false;
  if (actor.role === "SCHOOL_ADMIN") return true;
  if (actor.role === "COORDINATOR" || actor.role === "ACADEMIC_COORDINATOR") return COORDINATOR_TARGETS.includes(target.role);
  return false;
}

// Turns off the person's authenticator so their next sign-in sets it up
// again with a new QR code. Their old backup codes stop working too.
export async function resetTwoStep(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const session = await auth();
  if (!session?.user) return { error: "Sign in again first." };
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return { error: "Enter their email address." };

  const [actor, target] = await Promise.all([
    prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true, role: true, institutionId: true } }),
    prisma.user.findUnique({ where: { email }, select: { id: true, role: true, institutionId: true, name: true } }),
  ]);
  if (!actor || !target || !mayReset(actor, target)) return { error: "No account you can reset has that email." };

  await prisma.user.update({
    where: { id: target.id },
    data: { twoStepKey: null, twoStepPendingKey: null, twoStepEnabledAt: null, twoStepLastStep: null, twoStepBackupCodes: [] },
  });
  await logAudit({ actorId: actor.id, action: "TWO_STEP_RESET", entityType: "User", entityId: target.id, afterData: { email } });
  return { done: `${target.name} will set up two-step sign-in again the next time they sign in.` };
}
