"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";
import { appBaseUrl } from "@/lib/app-url";
import { countryByCode } from "@/lib/countries";
import { schoolAdminInviteEmailHtml, sendEmail } from "@/lib/email";

export type SchoolFormState = { error?: string; ok?: string } | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readSchool(formData: FormData) {
  const text = (key: string) => String(formData.get(key) ?? "").trim();
  return {
    name: text("name"),
    location: text("location"),
    country: text("country"),
    contactEmail: text("contactEmail").toLowerCase(),
    contactPhone: text("contactPhone"),
  };
}

function checkSchool(s: ReturnType<typeof readSchool>): string | null {
  if (!s.name) return "Enter the school's name.";
  if (!countryByCode(s.country)) return "Choose the school's country.";
  if (s.contactEmail && !EMAIL_RE.test(s.contactEmail)) return "The school contact email isn't valid.";
  return null;
}

// Adds a school and its first administrator, who is emailed a sign-in link.
export async function createSchool(_prev: SchoolFormState, formData: FormData): Promise<SchoolFormState> {
  const session = await requireRole("SUPER_ADMIN");
  const school = readSchool(formData);
  const problem = checkSchool(school);
  if (problem) return { error: problem };

  const adminName = String(formData.get("adminName") ?? "").trim();
  const adminEmail = String(formData.get("adminEmail") ?? "").trim().toLowerCase();
  const adminPassword = String(formData.get("adminPassword") ?? "");
  if (!adminName) return { error: "Enter the administrator's name." };
  if (!EMAIL_RE.test(adminEmail)) return { error: "Enter the administrator's email." };
  if (adminPassword && adminPassword.length < 8) return { error: "The temporary password needs at least 8 characters." };

  const [sameName, emailTaken] = await Promise.all([
    prisma.institution.findFirst({ where: { name: { equals: school.name, mode: "insensitive" } } }),
    prisma.user.findUnique({ where: { email: adminEmail } }),
  ]);
  if (sameName) return { error: "A school with that name is already on Praxxt." };
  if (emailTaken) return { error: "The administrator's email is already in use by another account." };

  const country = countryByCode(school.country)!;
  const { institution, admin } = await prisma.$transaction(async (tx) => {
    const institution = await tx.institution.create({
      data: {
        name: school.name,
        location: school.location || null,
        country: country.code,
        currency: country.currency,
        contactEmail: school.contactEmail || null,
        contactPhone: school.contactPhone || null,
      },
    });
    const admin = await tx.user.create({
      data: {
        institutionId: institution.id,
        role: "SCHOOL_ADMIN",
        name: adminName,
        email: adminEmail,
        status: "IMPORTED",
        passwordHash: adminPassword ? await bcrypt.hash(adminPassword, 10) : null,
      },
    });
    return { institution, admin };
  });
  await logAudit({
    actorId: session.user.id,
    action: "SCHOOL_CREATED",
    entityType: "Institution",
    entityId: institution.id,
    afterData: { name: institution.name, country: institution.country, adminUserId: admin.id },
  });

  const sent = await sendEmail({
    to: admin.email,
    subject: "Welcome to Praxxt",
    html: schoolAdminInviteEmailHtml({ adminName: admin.name, schoolName: institution.name, loginUrl: `${appBaseUrl()}/login` }),
  });
  if (sent.ok) await prisma.user.update({ where: { id: admin.id }, data: { status: "INVITED" } });

  redirect(`/admin/schools/${institution.id}?created=1${sent.ok ? "" : "&emailFailed=1"}`);
}

export async function updateSchool(institutionId: string, _prev: SchoolFormState, formData: FormData): Promise<SchoolFormState> {
  const session = await requireRole("SUPER_ADMIN");
  const existing = await prisma.institution.findUnique({ where: { id: institutionId } });
  if (!existing) return { error: "School not found." };
  const school = readSchool(formData);
  const problem = checkSchool(school);
  if (problem) return { error: problem };
  const sameName = await prisma.institution.findFirst({
    where: { id: { not: institutionId }, name: { equals: school.name, mode: "insensitive" } },
  });
  if (sameName) return { error: "Another school already has that name." };

  const country = countryByCode(school.country)!;
  await prisma.institution.update({
    where: { id: institutionId },
    data: {
      name: school.name,
      location: school.location || null,
      country: country.code,
      currency: country.currency,
      contactEmail: school.contactEmail || null,
      contactPhone: school.contactPhone || null,
    },
  });
  await logAudit({ actorId: session.user.id, action: "SCHOOL_UPDATED", entityType: "Institution", entityId: institutionId, afterData: school });
  revalidatePath(`/admin/schools/${institutionId}`);
  return { ok: "Saved." };
}

// Suspending stops everyone at the school from signing in (and signs out
// anyone already in at their next page); nothing is deleted.
export async function setSchoolActive(institutionId: string, isActive: boolean): Promise<{ error?: string }> {
  const session = await requireRole("SUPER_ADMIN");
  const school = await prisma.institution.findUnique({ where: { id: institutionId } });
  if (!school) return { error: "School not found." };
  const me = await prisma.user.findUniqueOrThrow({ where: { id: session.user.id }, select: { institutionId: true } });
  if (!isActive && me.institutionId === institutionId) {
    // Praxxt staff aren't blocked by it, but suspending the school their own
    // account sits under is almost certainly a mistake.
    return { error: "Your own account belongs to this school, so it can't be suspended from here." };
  }
  await prisma.institution.update({ where: { id: institutionId }, data: { isActive } });
  await logAudit({
    actorId: session.user.id,
    action: isActive ? "SCHOOL_REACTIVATED" : "SCHOOL_SUSPENDED",
    entityType: "Institution",
    entityId: institutionId,
  });
  revalidatePath(`/admin/schools/${institutionId}`);
  revalidatePath("/admin");
  return {};
}
