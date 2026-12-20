import { cache } from "react";
import { prisma } from "@/lib/prisma";

export type BlockReason = "account" | "school";

// Why an account may not use Praxxt right now: the account was deactivated,
// or Praxxt suspended its school. Praxxt staff (SUPER_ADMIN) aren't tied to
// a school's status. Cached per request, since every page asks.
export const accountBlockReason = cache(async (userId: string): Promise<BlockReason | null> => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isActive: true, role: true, institution: { select: { isActive: true } } },
  });
  return blockReasonFor(user);
});

export async function emailBlockReason(email: string): Promise<BlockReason | null> {
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { isActive: true, role: true, institution: { select: { isActive: true } } },
  });
  return user ? blockReasonFor(user) : null;
}

function blockReasonFor(
  user: { isActive: boolean; role: string; institution: { isActive: boolean } } | null
): BlockReason | null {
  if (!user || !user.isActive) return "account";
  if (user.role !== "SUPER_ADMIN" && !user.institution.isActive) return "school";
  return null;
}
