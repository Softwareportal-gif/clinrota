"use server";

import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { passwordProblem } from "@/lib/password-reset";
import { consume, LIMITS } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit-log";

export type ChangePasswordState = { error?: string; done?: boolean } | undefined;

// A signed-in person choosing a new password. The current one is asked
// for (if they have one), so a borrowed unlocked laptop isn't enough.
export async function changePassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const session = await auth();
  if (!session?.user) return { error: "Sign in again first." };
  const current = String(formData.get("current") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  const problem = passwordProblem(password, confirm);
  if (problem) return { error: problem };

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { passwordHash: true } });
  if (!user) return { error: "Sign in again first." };
  if (user.passwordHash) {
    if (!(await consume(`change-password:${session.user.id}`, LIMITS.loginEmail))) {
      return { error: "Too many tries. Wait 15 minutes, then try again." };
    }
    if (!(await bcrypt.compare(current, user.passwordHash))) return { error: "Your current password isn't right." };
  }

  await prisma.user.update({ where: { id: session.user.id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
  await logAudit({ actorId: session.user.id, action: "PASSWORD_CHANGED", entityType: "User", entityId: session.user.id });
  return { done: true };
}
