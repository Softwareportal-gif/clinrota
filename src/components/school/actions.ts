"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { defaultCompetencies } from "@/lib/default-competencies";
import { prisma } from "@/lib/prisma";
import { requireSchoolManager } from "@/lib/school-scope";
import { appBaseUrl } from "@/lib/app-url";
import { logAudit } from "@/lib/audit-log";
import { coordinatorInviteEmailHtml, schoolAdminInviteEmailHtml, sendEmail } from "@/lib/email";
import { REGULATORY_BODIES } from "@/lib/regulatory-bodies";

const REGULATORY_CODES = REGULATORY_BODIES.map((b) => b.code);

export type InviteState = { ok: true; message: string } | { ok: false; error: string } | undefined;
export type CreateProgramState = { error?: string } | undefined;

const MIN_PASSWORD_LENGTH = 8;

function readPerson(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    password: String(formData.get("password") ?? ""),
  };
}

function checkPerson({ name, email, password }: ReturnType<typeof readPerson>): string | null {
  if (!name) return "Enter their full name.";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email.";
  if (password && password.length < MIN_PASSWORD_LENGTH) {
    return `The temporary password needs at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

function inviteEmail(user: { name: string; email: string; role: string }, label: string) {
  const loginUrl = `${appBaseUrl()}/login`;
  return user.role === "SCHOOL_ADMIN"
    ? { subject: "Welcome to Praxxt", html: schoolAdminInviteEmailHtml({ adminName: user.name, schoolName: label, loginUrl }) }
    : {
        subject: "You've been added to Praxxt",
        html: coordinatorInviteEmailHtml({ coordinatorName: user.name, programName: label, loginUrl, academic: user.role === "ACADEMIC_COORDINATOR" }),
      };
}

// Emails the sign-in invitation and marks the account INVITED when it goes.
async function sendInvite(user: { id: string; name: string; email: string; role: string }, label: string) {
  const { subject, html } = inviteEmail(user, label);
  const result = await sendEmail({ to: user.email, subject, html });
  if (result.ok) {
    await prisma.user.updateMany({ where: { id: user.id, status: "IMPORTED" }, data: { status: "INVITED" } });
  }
  return result.ok;
}

function inviteMessage(name: string, emailed: boolean, hasPassword: boolean): InviteState {
  if (emailed) return { ok: true, message: `${name} has been added and emailed an invitation.` };
  return {
    ok: true,
    message: hasPassword
      ? `${name} has been added. The invitation email couldn't be sent, so share the login page and their temporary password with them yourself.`
      : `${name} has been added, but the invitation email couldn't be sent and they have no password yet. Use "Resend invitation" once email is working.`,
  };
}

export async function createProgram(
  institutionId: string | null,
  _prev: CreateProgramState,
  formData: FormData
): Promise<CreateProgramState> {
  const scope = await requireSchoolManager(institutionId);

  const name = String(formData.get("name") ?? "").trim();
  const degreeLevel = String(formData.get("degreeLevel") ?? "").trim();
  const disciplineTemplateId = String(formData.get("disciplineTemplateId") ?? "");
  const minCases = String(formData.get("defaultMinCases") ?? "").trim();
  const minHours = String(formData.get("defaultMinHours") ?? "").trim();

  if (!name) return { error: "Programme name is required." };
  if (!disciplineTemplateId) return { error: "Select a discipline template." };
  const template = await prisma.disciplineTemplate.findUnique({ where: { id: disciplineTemplateId } });
  if (!template || (template.institutionId && template.institutionId !== scope.institutionId)) {
    return { error: "That discipline template no longer exists." };
  }
  const duplicate = await prisma.program.findFirst({
    where: { institutionId: scope.institutionId, name: { equals: name, mode: "insensitive" } },
  });
  if (duplicate) return { error: "This school already has a programme with that name." };

  const program = await prisma.program.create({
    data: {
      institutionId: scope.institutionId,
      name,
      degreeLevel: degreeLevel || null,
      disciplineTemplateId,
      defaultMinCases: minCases ? Number(minCases) : null,
      defaultMinHours: minHours ? Number(minHours) : null,
      // Starter case types so students can log from day one; the
      // coordinator edits them under Competencies.
      competencies: { create: defaultCompetencies(disciplineTemplateId).map((name) => ({ name })) },
    },
  });
  await logAudit({ actorId: scope.userId, action: "PROGRAM_CREATED", entityType: "Program", entityId: program.id, afterData: { name } });
  redirect(`${scope.homePath}?programCreated=${program.id}`);
}

// A programme can't run until it has a clinical coordinator: they bring in
// its students and supervisors.
export async function addCoordinator(programId: string, _prev: InviteState, formData: FormData): Promise<InviteState> {
  return addProgrammeCoordinator("COORDINATOR", programId, formData);
}

// The programme's academic coordinator, who issues eligibility letters.
export async function addAcademicCoordinator(programId: string, _prev: InviteState, formData: FormData): Promise<InviteState> {
  return addProgrammeCoordinator("ACADEMIC_COORDINATOR", programId, formData);
}

async function addProgrammeCoordinator(
  role: "COORDINATOR" | "ACADEMIC_COORDINATOR",
  programId: string,
  formData: FormData
): Promise<InviteState> {
  const target = await prisma.program.findUnique({ where: { id: programId }, select: { institutionId: true } });
  const scope = await requireSchoolManager(target?.institutionId);
  const program = await prisma.program.findFirst({ where: { id: programId, institutionId: scope.institutionId } });
  if (!program) return { ok: false, error: "That programme no longer exists." };

  const person = readPerson(formData);
  const problem = checkPerson(person);
  if (problem) return { ok: false, error: problem };
  const existing = await prisma.user.findUnique({ where: { email: person.email }, include: { coordinatorProfile: true } });
  if (existing) {
    // The same person coordinating another of the school's programmes:
    // give their account this programme too, rather than a second login.
    if (existing.institutionId !== scope.institutionId || existing.role !== role || !existing.coordinatorProfile) {
      return { ok: false, error: "That email is already in use by another account." };
    }
    await prisma.coordinatorProgramme.upsert({
      where: { coordinatorProfileId_programId: { coordinatorProfileId: existing.coordinatorProfile.id, programId: program.id } },
      create: { coordinatorProfileId: existing.coordinatorProfile.id, programId: program.id },
      update: {},
    });
    await logAudit({ actorId: scope.userId, action: "COORDINATOR_PROGRAMME_ADDED", entityType: "User", entityId: existing.id, afterData: { programId } });
    revalidatePath(scope.homePath);
    return { ok: true, message: `${existing.name} already has an account, so ${program.name} has been added to it. They switch between programmes from the menu.` };
  }

  const user = await prisma.user.create({
    data: {
      institutionId: scope.institutionId,
      role,
      name: person.name,
      email: person.email,
      status: "IMPORTED",
      passwordHash: person.password ? await bcrypt.hash(person.password, 10) : null,
      coordinatorProfile: { create: { programId: program.id, programmes: { create: { programId: program.id } } } },
    },
  });
  await logAudit({
    actorId: scope.userId,
    action: role === "ACADEMIC_COORDINATOR" ? "ACADEMIC_COORDINATOR_ADDED" : "COORDINATOR_ADDED",
    entityType: "User",
    entityId: user.id,
    afterData: { programId },
  });
  const emailed = await sendInvite(user, program.name);
  revalidatePath(scope.homePath);
  return inviteMessage(person.name, emailed, !!person.password);
}

export async function addSchoolAdmin(
  institutionId: string | null,
  _prev: InviteState,
  formData: FormData
): Promise<InviteState> {
  const scope = await requireSchoolManager(institutionId);
  const school = await prisma.institution.findUniqueOrThrow({ where: { id: scope.institutionId } });

  const person = readPerson(formData);
  const problem = checkPerson(person);
  if (problem) return { ok: false, error: problem };
  if (await prisma.user.findUnique({ where: { email: person.email } })) {
    return { ok: false, error: "That email is already in use by another account." };
  }

  const user = await prisma.user.create({
    data: {
      institutionId: school.id,
      role: "SCHOOL_ADMIN",
      name: person.name,
      email: person.email,
      status: "IMPORTED",
      passwordHash: person.password ? await bcrypt.hash(person.password, 10) : null,
    },
  });
  await logAudit({ actorId: scope.userId, action: "SCHOOL_ADMIN_ADDED", entityType: "User", entityId: user.id, afterData: { institutionId: school.id } });
  const emailed = await sendInvite(user, school.name);
  revalidatePath(scope.homePath);
  return inviteMessage(person.name, emailed, !!person.password);
}

// For a coordinator or school administrator who hasn't signed in yet.
export async function resendInvitation(userId: string): Promise<{ ok: boolean; message: string }> {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    include: { institution: true, coordinatorProfile: { include: { program: true } } },
  });
  const scope = await requireSchoolManager(target?.institutionId);
  if (!target || target.institutionId !== scope.institutionId || !["COORDINATOR", "ACADEMIC_COORDINATOR", "SCHOOL_ADMIN"].includes(target.role)) {
    return { ok: false, message: "That person wasn't found." };
  }
  if (target.status === "ACTIVE") return { ok: false, message: `${target.name} has already signed in.` };
  const label = target.role === "SCHOOL_ADMIN" ? target.institution.name : (target.coordinatorProfile?.program.name ?? target.institution.name);
  const emailed = await sendInvite(target, label);
  revalidatePath(scope.homePath);
  return emailed
    ? { ok: true, message: `Invitation sent to ${target.email}.` }
    : { ok: false, message: "The email couldn't be sent. Check the email settings and try again." };
}

// Lets a clinical coordinator issue eligibility letters too, for schools
// without a separate academic coordinator.
export async function setIssuesEligibility(coordinatorProfileId: string, allowed: boolean): Promise<{ error?: string }> {
  const target = await prisma.coordinatorProfile.findUnique({
    where: { id: coordinatorProfileId },
    include: { program: { select: { institutionId: true } }, user: { select: { role: true } } },
  });
  const scope = await requireSchoolManager(target?.program.institutionId);
  if (!target || target.program.institutionId !== scope.institutionId || target.user.role !== "COORDINATOR") {
    return { error: "Coordinator not found." };
  }
  await prisma.coordinatorProfile.update({ where: { id: target.id }, data: { issuesEligibility: allowed } });
  await logAudit({
    actorId: scope.userId,
    action: allowed ? "ELIGIBILITY_ISSUER_GRANTED" : "ELIGIBILITY_ISSUER_REMOVED",
    entityType: "CoordinatorProfile",
    entityId: target.id,
  });
  revalidatePath(scope.homePath);
  return {};
}

// Takes a coordinator off one programme. Someone left with no programme is
// deactivated, so they can no longer sign in or issue letters.
export async function removeFromProgramme(coordinatorProfileId: string, programId: string): Promise<{ error?: string }> {
  const target = await prisma.coordinatorProfile.findUnique({
    where: { id: coordinatorProfileId },
    include: { user: true, programmes: true },
  });
  const scope = await requireSchoolManager(target?.user.institutionId);
  if (!target || target.user.institutionId !== scope.institutionId) return { error: "Coordinator not found." };

  const remaining = [...new Set([target.programId, ...target.programmes.map((a) => a.programId)])].filter((id) => id !== programId);
  await prisma.coordinatorProgramme.deleteMany({ where: { coordinatorProfileId: target.id, programId } });
  if (remaining.length === 0) {
    await prisma.user.update({ where: { id: target.userId }, data: { isActive: false } });
  } else if (target.programId === programId) {
    await prisma.coordinatorProfile.update({ where: { id: target.id }, data: { programId: remaining[0] } });
  }
  await logAudit({
    actorId: scope.userId,
    action: remaining.length === 0 ? "COORDINATOR_DEACTIVATED" : "COORDINATOR_PROGRAMME_REMOVED",
    entityType: "User",
    entityId: target.userId,
    afterData: { programId },
  });
  revalidatePath(scope.homePath);
  return {};
}

// Lets a deactivated coordinator sign in again, in this programme.
export async function reactivateCoordinator(coordinatorProfileId: string, programId: string): Promise<{ error?: string }> {
  const target = await prisma.coordinatorProfile.findUnique({ where: { id: coordinatorProfileId }, include: { user: true } });
  const scope = await requireSchoolManager(target?.user.institutionId);
  if (!target || target.user.institutionId !== scope.institutionId) return { error: "Coordinator not found." };
  const program = await prisma.program.findFirst({ where: { id: programId, institutionId: scope.institutionId } });
  if (!program) return { error: "Programme not found." };
  await prisma.$transaction([
    prisma.user.update({ where: { id: target.userId }, data: { isActive: true } }),
    prisma.coordinatorProfile.update({ where: { id: target.id }, data: { programId } }),
    prisma.coordinatorProgramme.upsert({
      where: { coordinatorProfileId_programId: { coordinatorProfileId: target.id, programId } },
      create: { coordinatorProfileId: target.id, programId },
      update: {},
    }),
  ]);
  await logAudit({ actorId: scope.userId, action: "COORDINATOR_REACTIVATED", entityType: "User", entityId: target.userId, afterData: { programId } });
  revalidatePath(scope.homePath);
  return {};
}

// The council a programme's graduates sit; eligibility letters go to it.
export async function setProgrammeCouncil(programId: string, regulatoryBody: string): Promise<{ error?: string }> {
  const target = await prisma.program.findUnique({ where: { id: programId }, select: { institutionId: true } });
  const scope = await requireSchoolManager(target?.institutionId);
  if (!target || target.institutionId !== scope.institutionId) return { error: "Programme not found." };
  if (regulatoryBody && !REGULATORY_CODES.includes(regulatoryBody)) return { error: "Choose a council from the list." };
  await prisma.program.update({ where: { id: programId }, data: { regulatoryBody: regulatoryBody || null } });
  await logAudit({ actorId: scope.userId, action: "PROGRAM_COUNCIL_SET", entityType: "Program", entityId: programId, afterData: { regulatoryBody } });
  revalidatePath(scope.homePath);
  return {};
}

// Programme-wide clinical totals a student needs for an eligibility letter.
export async function setProgrammeTotals(programId: string, hours: string, cases: string): Promise<{ error?: string; done?: string }> {
  const target = await prisma.program.findUnique({ where: { id: programId }, select: { institutionId: true } });
  const scope = await requireSchoolManager(target?.institutionId);
  if (!target || target.institutionId !== scope.institutionId) return { error: "Programme not found." };
  const h = hours.trim() === "" ? null : Number(hours);
  const c = cases.trim() === "" ? null : Number(cases);
  if (h !== null && (!Number.isFinite(h) || h < 0 || h > 20000)) return { error: "Hours must be between 0 and 20000." };
  if (c !== null && (!Number.isInteger(c) || c < 0 || c > 10000)) return { error: "Cases must be a whole number up to 10000." };
  await prisma.program.update({ where: { id: programId }, data: { totalMinHours: h, totalMinCases: c } });
  await logAudit({ actorId: scope.userId, action: "PROGRAM_TOTALS_SET", entityType: "Program", entityId: programId, afterData: { totalMinHours: h, totalMinCases: c } });
  revalidatePath(scope.homePath);
  return { done: "Saved" };
}
