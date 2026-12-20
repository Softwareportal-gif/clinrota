import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { Role } from "@/generated/prisma/client";
import { loginPageForRole, ROLE_HOME } from "@/lib/role-routes";
import { accountBlockReason } from "@/lib/account-access";

export async function requireRole(role: Role) {
  const session = await auth();
  if (!session?.user) redirect(loginPageForRole(role));
  if (session.user.role !== role) redirect(ROLE_HOME[session.user.role]);
  // Sessions are signed tokens, so a deactivated account or a suspended
  // school is caught here rather than when the token expires.
  if (await accountBlockReason(session.user.id)) redirect("/account-disabled");
  return session;
}
