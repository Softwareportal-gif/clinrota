import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { Role } from "@/generated/prisma/client";
import { loginPageForRole, ROLE_HOME } from "@/lib/role-routes";
import { accountBlockReason } from "@/lib/account-access";
import { prisma } from "@/lib/prisma";

export async function requireRole(role: Role) {
  const session = await auth();
  if (!session?.user) redirect(loginPageForRole(role));
  if (session.user.role !== role) redirect(ROLE_HOME[session.user.role]);
  // Sessions are signed tokens, so a deactivated account or a suspended
  // school is caught here rather than when the token expires.
  if (await accountBlockReason(session.user.id)) redirect("/account-disabled");
  return session;
}

// Programme staff who may issue eligibility letters: an academic
// coordinator, or a clinical coordinator the school lets issue them too.
// Returns their coordinator profile (both roles have one).
export async function requireEligibilityIssuer() {
  const session = await auth();
  const role = session?.user?.role;
  if (!session?.user) redirect("/login");
  if (role !== "ACADEMIC_COORDINATOR" && role !== "COORDINATOR") redirect(ROLE_HOME[session.user.role]);
  if (await accountBlockReason(session.user.id)) redirect("/account-disabled");
  const profile = await prisma.coordinatorProfile.findUnique({
    where: { userId: session.user.id },
    include: { program: { include: { institution: true } }, user: true },
  });
  if (!profile || (role === "COORDINATOR" && !profile.issuesEligibility)) redirect(ROLE_HOME[session.user.role]);
  return { session, profile, homePath: role === "ACADEMIC_COORDINATOR" ? "/academic" : "/coordinator/eligibility" };
}

// The coordinator profile of either kind of programme coordinator.
export async function requireProgrammeCoordinator() {
  const session = await auth();
  const role = session?.user?.role;
  if (!session?.user) redirect("/login");
  if (role !== "ACADEMIC_COORDINATOR" && role !== "COORDINATOR") redirect(ROLE_HOME[session.user.role]);
  if (await accountBlockReason(session.user.id)) redirect("/account-disabled");
  const profile = await prisma.coordinatorProfile.findUniqueOrThrow({
    where: { userId: session.user.id },
    include: { program: true },
  });
  return { session, profile };
}

// A licensing council's staff member, with the council they work for.
export async function requireAgency() {
  const session = await requireRole("AGENCY");
  const profile = await prisma.agencyProfile.findUnique({ where: { userId: session.user.id } });
  if (!profile) redirect("/account-disabled");
  return { session, profile };
}
