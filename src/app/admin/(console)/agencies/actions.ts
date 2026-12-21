"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";
import { appBaseUrl } from "@/lib/app-url";
import { agencyInviteEmailHtml, sendEmail } from "@/lib/email";
import { AGENCIES_INSTITUTION_ID } from "@/lib/institutions";
import { regulatoryBody } from "@/lib/regulatory-bodies";

export type AgencyFormState = { ok: true; message: string } | { ok: false; error: string } | undefined;

const PATH = "/admin/agencies";

async function sendAgencyInvite(user: { id: string; name: string; email: string }, councilName: string): Promise<boolean> {
  const result = await sendEmail({
    to: user.email,
    subject: "Your Praxxt council account",
    html: agencyInviteEmailHtml({ name: user.name, councilName, loginUrl: `${appBaseUrl()}/login` }),
  });
  if (result.ok) await prisma.user.updateMany({ where: { id: user.id, status: "IMPORTED" }, data: { status: "INVITED" } });
  return result.ok;
}

// A council staff account. Only Praxxt creates these: councils see every
// school's letters to them, so accounts are checked before they're made.
export async function addAgencyUser(_prev: AgencyFormState, formData: FormData): Promise<AgencyFormState> {
  const session = await requireRole("SUPER_ADMIN");
  const body = regulatoryBody(String(formData.get("regulatoryBody") ?? ""));
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const jobTitle = String(formData.get("jobTitle") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!body) return { ok: false, error: "Choose the council." };
  if (!name || name.length > 120) return { ok: false, error: "Enter their full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  if (jobTitle.length > 120) return { ok: false, error: "Keep the job title under 120 characters." };
  if (password && password.length < 8) return { ok: false, error: "The temporary password needs at least 8 characters." };
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return { ok: false, error: "That email is already in use by another account." };
  }

  const user = await prisma.user.create({
    data: {
      institutionId: AGENCIES_INSTITUTION_ID,
      role: "AGENCY",
      name,
      email,
      status: "IMPORTED",
      passwordHash: password ? await bcrypt.hash(password, 10) : null,
      agencyProfile: { create: { regulatoryBody: body.code, jobTitle: jobTitle || null } },
    },
  });
  await logAudit({ actorId: session.user.id, action: "AGENCY_USER_ADDED", entityType: "User", entityId: user.id, afterData: { regulatoryBody: body.code } });
  const emailed = await sendAgencyInvite(user, body.name);
  revalidatePath(PATH);
  if (emailed) return { ok: true, message: `${name} has been added and emailed an invitation.` };
  return {
    ok: true,
    message: password
      ? `${name} has been added. The invitation email couldn't be sent, so share the login page and their temporary password with them yourself.`
      : `${name} has been added, but the invitation email couldn't be sent and they have no password yet. Use "Resend invitation" once email is working.`,
  };
}

async function agencyUser(userId: string) {
  return prisma.user.findFirst({ where: { id: userId, role: "AGENCY" }, include: { agencyProfile: true } });
}

export async function setAgencyUserActive(userId: string, isActive: boolean): Promise<{ error?: string }> {
  const session = await requireRole("SUPER_ADMIN");
  const user = await agencyUser(userId);
  if (!user) return { error: "Account not found." };
  await prisma.user.update({ where: { id: user.id }, data: { isActive } });
  await logAudit({ actorId: session.user.id, action: isActive ? "AGENCY_USER_REACTIVATED" : "AGENCY_USER_DEACTIVATED", entityType: "User", entityId: user.id });
  revalidatePath(PATH);
  return {};
}

export async function resendAgencyInvite(userId: string): Promise<{ ok: boolean; message: string }> {
  await requireRole("SUPER_ADMIN");
  const user = await agencyUser(userId);
  if (!user) return { ok: false, message: "Account not found." };
  if (user.status === "ACTIVE") return { ok: false, message: `${user.name} has already signed in.` };
  const body = regulatoryBody(user.agencyProfile?.regulatoryBody ?? "");
  const emailed = await sendAgencyInvite(user, body?.name ?? "council");
  revalidatePath(PATH);
  return emailed
    ? { ok: true, message: `Invitation sent to ${user.email}.` }
    : { ok: false, message: "The email couldn't be sent. Check the email settings and try again." };
}
