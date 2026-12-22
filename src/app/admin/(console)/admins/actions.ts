"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";
import { appBaseUrl } from "@/lib/app-url";
import { noticeEmailHtml, sendEmail } from "@/lib/email";
import { passwordProblem } from "@/lib/password-reset";
import { PRAXXT_STAFF_INSTITUTION_ID } from "@/lib/institutions";

export type AddAdminState = { ok: true; message: string } | { ok: false; error: string } | undefined;

// Another Praxxt administrator with full access: a backup, so the company
// is never locked out of its own console, and each can reset the other's
// two-step sign-in.
export async function addAdmin(_prev: AddAdminState, formData: FormData): Promise<AddAdminState> {
  const session = await requireRole("SUPER_ADMIN");
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!name || name.length > 120) return { ok: false, error: "Enter their full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  const problem = passwordProblem(password, password);
  if (problem) return { ok: false, error: `Temporary password: ${problem}` };
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return { ok: false, error: "That email already has a Praxxt account. Use a different one." };
  }

  await prisma.institution.upsert({
    where: { id: PRAXXT_STAFF_INSTITUTION_ID },
    create: { id: PRAXXT_STAFF_INSTITUTION_ID, name: "Praxxt staff" },
    update: {},
  });
  const user = await prisma.user.create({
    data: {
      name,
      email,
      role: "SUPER_ADMIN",
      institutionId: PRAXXT_STAFF_INSTITUTION_ID,
      passwordHash: await bcrypt.hash(password, 10),
      status: "INVITED",
    },
  });
  await logAudit({ actorId: session.user.id, action: "ADMIN_ADDED", entityType: "User", entityId: user.id, afterData: { email } });

  const sent = await sendEmail({
    to: email,
    subject: "You're a Praxxt administrator",
    html: noticeEmailHtml({
      heading: "Your Praxxt admin account",
      greetingName: name,
      paragraphs: [
        `${session.user.name ?? "A Praxxt administrator"} added you as a Praxxt administrator. Sign in with this email and the temporary password they give you.`,
        "At your first sign-in you'll set up a code app on your phone. Then change your password from the link beside Sign out.",
      ],
      button: { label: "Sign in", url: `${appBaseUrl()}/admin/login` },
    }),
  });
  revalidatePath("/admin/admins");
  return {
    ok: true,
    message: sent.ok
      ? `${name} is added and has been emailed. Give them the temporary password yourself, not by email.`
      : `${name} is added, but the email didn't send. Tell them to sign in at www.praxxt.com/admin/login with the temporary password.`,
  };
}
