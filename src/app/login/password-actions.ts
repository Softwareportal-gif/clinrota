"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { appBaseUrl } from "@/lib/app-url";
import { noticeEmailHtml, sendEmail } from "@/lib/email";
import { emailBlockReason } from "@/lib/account-access";
import { consume, LIMITS, requestIp } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit-log";
import { loginPageForRole } from "@/lib/role-routes";
import {
  clearResetTokens,
  createResetToken,
  passwordProblem,
  RESET_LINK_HOURS,
  resetTokenUserId,
} from "@/lib/password-reset";

export type ForgotState = { error?: string; sent?: boolean } | undefined;
export type ResetState = { error?: string } | undefined;

// Always answers the same way whether or not the address has an account,
// so the form can't be used to find out who is on Praxxt.
export async function requestPasswordReset(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email || !email.includes("@")) return { error: "Enter your email address." };

  const ipOk = await consume(`reset:ip:${await requestIp()}`, LIMITS.passwordResetIp);
  const emailOk = ipOk && (await consume(`reset:email:${email}`, LIMITS.passwordResetEmail));
  if (!ipOk || !emailOk) return { error: "Too many reset requests. Try again in an hour." };

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true } });
  if (user && !(await emailBlockReason(email))) {
    const token = await createResetToken(user.id);
    const url = `${appBaseUrl()}/login/reset?token=${encodeURIComponent(token)}`;
    const result = await sendEmail({
      to: email,
      subject: "Reset your Praxxt password",
      html: noticeEmailHtml({
        heading: "Reset your password",
        greetingName: user.name,
        paragraphs: [
          "Someone asked to reset the password for your Praxxt account. Use the button below to choose a new one.",
          `The link works once and expires in ${RESET_LINK_HOURS} hour. If you didn't ask for this, ignore this email; your password stays the same.`,
        ],
        button: { label: "Choose a new password", url },
      }),
    });
    if (!result.ok) return { error: "We couldn't send the email just now. Try again in a few minutes." };
  }
  return { sent: true };
}

export async function resetPassword(token: string, _prev: ResetState, formData: FormData): Promise<ResetState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const problem = passwordProblem(password, confirm);
  if (problem) return { error: problem };

  const userId = await resetTokenUserId(token);
  if (!userId) return { error: "This link has expired or was already used. Ask for a new one." };

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true } });
  if (!user || (await emailBlockReason(user.email))) {
    await clearResetTokens(userId);
    return { error: "This account can't sign in. Contact your school administrator." };
  }

  await prisma.user.update({
    where: { id: user.id },
    // Opening the emailed link proves the address, the same as a sign-in link.
    data: { passwordHash: await bcrypt.hash(password, 10), status: "ACTIVE", emailVerified: new Date() },
  });
  await clearResetTokens(user.id);
  await logAudit({ actorId: user.id, action: "PASSWORD_RESET", entityType: "User", entityId: user.id });

  redirect(`${loginPageForRole(user.role)}?reset=done`);
}
