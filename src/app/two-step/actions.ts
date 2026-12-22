"use server";

import { redirect } from "next/navigation";
import { auth, unstable_update } from "@/auth";
import { prisma } from "@/lib/prisma";
import { consume, LIMITS } from "@/lib/rate-limit";
import { ROLE_HOME } from "@/lib/role-routes";
import { logAudit } from "@/lib/audit-log";
import {
  decryptKey,
  hashBackupCode,
  looksLikeBackupCode,
  matchCode,
  newBackupCodes,
  twoStepProof,
} from "@/lib/two-step";

export type CodeState = { error?: string; backupCodes?: string[]; proof?: string } | undefined;

const TOO_MANY = "Too many tries. Wait 15 minutes, then try again.";
const WRONG = "That code didn't work. Check the app and type the 6 digits showing now.";

// The sign-in waiting for its second step, from the session itself (never
// from the form), so a code can only finish the sign-in it was typed into.
async function pendingSignIn() {
  const pending = (await auth())?.twoStepPending;
  if (!pending) redirect("/login");
  return pending;
}

// Marks this sign-in as checked and goes to the person's home page.
async function finish(userId: string, sid: string, role: keyof typeof ROLE_HOME): Promise<never> {
  await unstable_update({ twoStepProof: twoStepProof(userId, sid) } as never);
  redirect(ROLE_HOME[role]);
}

// Sign-in for someone who has set up their authenticator app: a 6-digit
// code from it, or one of their backup codes (each works once).
export async function checkCode(_prev: CodeState, formData: FormData): Promise<CodeState> {
  const pending = await pendingSignIn();
  if (!(await consume(`two-step:${pending.id}`, LIMITS.twoStepCode))) return { error: TOO_MANY };
  const code = String(formData.get("code") ?? "").trim();

  const user = await prisma.user.findUnique({
    where: { id: pending.id },
    select: { twoStepKey: true, twoStepLastStep: true, twoStepBackupCodes: true },
  });
  if (!user?.twoStepKey) redirect("/two-step");

  if (looksLikeBackupCode(code)) {
    const hash = hashBackupCode(code);
    if (!user.twoStepBackupCodes.includes(hash)) return { error: "That backup code didn't work, or was already used." };
    await prisma.user.update({
      where: { id: pending.id },
      data: { twoStepBackupCodes: user.twoStepBackupCodes.filter((h) => h !== hash) },
    });
    await logAudit({ actorId: pending.id, action: "TWO_STEP_BACKUP_CODE_USED", entityType: "User", entityId: pending.id });
    return finish(pending.id, pending.sid, pending.role);
  }

  const step = matchCode(decryptKey(user.twoStepKey), code, user.twoStepLastStep);
  if (step === null) return { error: WRONG };
  // Only moves forward, so two sign-ins racing with one code can't both pass.
  const { count } = await prisma.user.updateMany({
    where: { id: pending.id, OR: [{ twoStepLastStep: null }, { twoStepLastStep: { lt: step } }] },
    data: { twoStepLastStep: step },
  });
  if (count === 0) return { error: WRONG };
  return finish(pending.id, pending.sid, pending.role);
}

// First-time setup: the first correct code from the newly scanned key turns
// two-step sign-in on and returns the backup codes to show once. The
// sign-in is finished by continueAfterSetup, once they've been saved.
export async function confirmSetup(_prev: CodeState, formData: FormData): Promise<CodeState> {
  const pending = await pendingSignIn();
  if (!(await consume(`two-step:${pending.id}`, LIMITS.twoStepCode))) return { error: TOO_MANY };
  const code = String(formData.get("code") ?? "").trim();

  const user = await prisma.user.findUnique({
    where: { id: pending.id },
    select: { twoStepKey: true, twoStepPendingKey: true },
  });
  if (user?.twoStepKey || !user?.twoStepPendingKey) redirect("/two-step");

  const step = matchCode(decryptKey(user.twoStepPendingKey), code, null);
  if (step === null) return { error: WRONG };

  const backupCodes = newBackupCodes();
  const { count } = await prisma.user.updateMany({
    where: { id: pending.id, twoStepKey: null, twoStepPendingKey: user.twoStepPendingKey },
    data: {
      twoStepKey: user.twoStepPendingKey,
      twoStepPendingKey: null,
      twoStepEnabledAt: new Date(),
      twoStepLastStep: step,
      twoStepBackupCodes: backupCodes.map(hashBackupCode),
    },
  });
  if (count === 0) redirect("/two-step");
  await logAudit({ actorId: pending.id, action: "TWO_STEP_ENABLED", entityType: "User", entityId: pending.id });
  return { backupCodes, proof: twoStepProof(pending.id, pending.sid) };
}

// After the backup codes are shown: finishes the sign-in with the proof
// confirmSetup made. The session only accepts a proof made by the server
// for this exact sign-in, so this can't be used to skip the code.
export async function continueAfterSetup(proof: string): Promise<void> {
  const pending = await pendingSignIn();
  await unstable_update({ twoStepProof: proof } as never);
  redirect(ROLE_HOME[pending.role]);
}
