"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { statusForNewRotation } from "@/lib/rotation-status";

export type RawRotationRow = {
  studentEmail: string;
  studentId: string;
  placementHospital: string;
  department: string;
  supervisorEmail: string;
  startDate: string;
  endDate: string;
};

export type RotationRowResult = {
  row: number;
  raw: RawRotationRow;
  status: "ok" | "error";
  errors: string[];
  // resolved IDs (populated when status === "ok")
  studentProfileId?: string;
  studentName?: string;
  clinicalSiteId?: string;
  clinicalSiteName?: string;
  siteDepartmentId?: string;
  supervisorProfileId?: string;
  supervisorName?: string;
};

export async function validateRotationRows(
  rows: RawRotationRow[]
): Promise<RotationRowResult[]> {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);
  const { programId } = coordinatorProfile;
  const institutionId = coordinatorProfile.program.institutionId;

  // Bulk-fetch everything we might need
  const [students, sites, supervisors] = await Promise.all([
    prisma.studentProfile.findMany({
      where: { programId },
      include: { user: { select: { email: true, name: true } } },
    }),
    prisma.clinicalSite.findMany({
      where: { institutionId },
      include: { departments: true },
    }),
    prisma.supervisorProfile.findMany({
      where: { user: { institutionId } },
      include: { user: { select: { email: true, name: true } } },
    }),
  ]);

  const studentByEmail = new Map(students.map((s) => [s.user.email.toLowerCase(), s]));
  const studentByIdNumber = new Map(students.map((s) => [s.studentIdNumber.toLowerCase(), s]));
  const siteByName = new Map(sites.map((s) => [s.name.toLowerCase().trim(), s]));
  const supervisorByEmail = new Map(supervisors.map((s) => [s.user.email.toLowerCase(), s]));

  return rows.map((raw, i) => {
    const errors: string[] = [];
    const result: RotationRowResult = { row: i + 1, raw, status: "ok", errors };

    // ── student ──────────────────────────────────────────────────────────
    const emailKey = raw.studentEmail?.trim().toLowerCase();
    const idKey = raw.studentId?.trim().toLowerCase();
    const student = (emailKey && studentByEmail.get(emailKey)) || (idKey && studentByIdNumber.get(idKey));
    if (!student) {
      errors.push(
        emailKey || idKey
          ? `Student not found (email: ${raw.studentEmail || "—"}, ID: ${raw.studentId || "—"}). Make sure they are imported first.`
          : "Student email or student ID is required."
      );
    } else {
      result.studentProfileId = student.id;
      result.studentName = student.user.name;
    }

    // ── clinical site ─────────────────────────────────────────────────────
    const siteKey = raw.placementHospital?.trim().toLowerCase();
    if (!siteKey) {
      errors.push("Placement hospital is required.");
    } else {
      const site = siteByName.get(siteKey);
      if (!site) {
        errors.push(`Clinical site "${raw.placementHospital}" not found. Add it under Clinical Sites first, or check the spelling.`);
      } else {
        result.clinicalSiteId = site.id;
        result.clinicalSiteName = site.name;

        // optional department
        const deptKey = raw.department?.trim().toLowerCase();
        if (deptKey) {
          const dept = site.departments.find((d) => d.name.toLowerCase().trim() === deptKey);
          if (!dept) {
            errors.push(`Department "${raw.department}" not found at ${site.name}.`);
          } else {
            result.siteDepartmentId = dept.id;
          }
        }
      }
    }

    // ── supervisor ────────────────────────────────────────────────────────
    const supKey = raw.supervisorEmail?.trim().toLowerCase();
    if (!supKey) {
      errors.push("Supervisor email is required.");
    } else {
      const supervisor = supervisorByEmail.get(supKey);
      if (!supervisor) {
        errors.push(`Supervisor "${raw.supervisorEmail}" not found. Make sure their account exists first.`);
      } else {
        result.supervisorProfileId = supervisor.id;
        result.supervisorName = supervisor.user.name;
      }
    }

    // ── dates ─────────────────────────────────────────────────────────────
    const start = raw.startDate ? new Date(raw.startDate) : null;
    const end = raw.endDate ? new Date(raw.endDate) : null;
    if (!start || isNaN(start.getTime())) errors.push("Start date is missing or invalid (use YYYY-MM-DD).");
    if (!end || isNaN(end.getTime())) errors.push("End date is missing or invalid (use YYYY-MM-DD).");
    if (start && end && !isNaN(start.getTime()) && !isNaN(end.getTime()) && end < start) {
      errors.push("End date must be on or after start date.");
    }

    result.status = errors.length === 0 ? "ok" : "error";
    return result;
  });
}

export type ConfirmRotationImportResult = {
  created: number;
  skipped: number;
};

export async function confirmRotationImport(
  rows: RawRotationRow[]
): Promise<ConfirmRotationImportResult> {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);
  const { programId } = coordinatorProfile;
  const institutionId = coordinatorProfile.program.institutionId;

  // Re-validate (never trust client-side validation for writes)
  const results = await validateRotationRows(rows);
  const valid = results.filter((r) => r.status === "ok");

  let created = 0;
  for (const r of valid) {
    const start = new Date(r.raw.startDate);
    const end = new Date(r.raw.endDate);

    // Look up cohortId from the student
    const student = await prisma.studentProfile.findUnique({
      where: { id: r.studentProfileId! },
      select: { cohortId: true },
    });

    await prisma.rotation.create({
      data: {
        studentId: r.studentProfileId!,
        programId,
        cohortId: student?.cohortId ?? null,
        clinicalSiteId: r.clinicalSiteId!,
        siteDepartmentId: r.siteDepartmentId ?? null,
        supervisorId: r.supervisorProfileId!,
        startDate: start,
        endDate: end,
        status: statusForNewRotation(start),
      },
    });
    created++;
  }

  return { created, skipped: results.length - valid.length };
}
