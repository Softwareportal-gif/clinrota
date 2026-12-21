import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

// Password-reset links reuse NextAuth's VerificationToken table: the
// identifier is "password-reset:<userId>", which never collides with the
// emailed sign-in links (those use the plain email address). Only a hash of
// the token is stored, so a leaked database row can't be turned into a link.
const PREFIX = "password-reset:";
export const RESET_LINK_HOURS = 1;
export const MIN_PASSWORD_LENGTH = 8;

export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Replaces any earlier link for this account and returns the new raw token,
// which goes only into the email.
export async function createResetToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const identifier = `${PREFIX}${userId}`;
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({
      data: {
        identifier,
        token: hashResetToken(token),
        expires: new Date(Date.now() + RESET_LINK_HOURS * 60 * 60 * 1000),
      },
    }),
  ]);
  return token;
}

// The account a reset link belongs to, or null when the link is unknown,
// used or expired.
export async function resetTokenUserId(token: string): Promise<string | null> {
  if (!token) return null;
  const row = await prisma.verificationToken.findUnique({ where: { token: hashResetToken(token) } });
  if (!row || !row.identifier.startsWith(PREFIX) || row.expires < new Date()) return null;
  return row.identifier.slice(PREFIX.length);
}

export async function clearResetTokens(userId: string): Promise<void> {
  await prisma.verificationToken.deleteMany({ where: { identifier: `${PREFIX}${userId}` } });
}

// "Password must..." message, or null when the new password is acceptable.
export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > 200) return "That password is too long.";
  if (password !== confirm) return "The two passwords don't match.";
  return null;
}
