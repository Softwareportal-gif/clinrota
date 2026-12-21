"use server";

import { randomInt } from "node:crypto";
import Papa from "papaparse";
import { readSheet } from "read-excel-file/node";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { logAudit } from "@/lib/audit-log";
import { getEffectiveDocStatus, isCompliant } from "@/lib/compliance-status";
import { getSiteContractStatus, isSiteContractIssue } from "@/lib/site-status";
import { statusForNewRotation } from "@/lib/rotation-status";
import { formatDateRange } from "@/lib/format-date";
import { appBaseUrl } from "@/lib/app-url";
import { placementPostedEmailHtml, sendEmail } from "@/lib/email";
import {
  MAX_PLACEMENT_FILE_BYTES,
  allocatePlacements,
  matchSite,
  parsePlacementSheet,
  seededRandom,
  type AllocationStudent,
  type Cell,
  type SheetStudentRow,
} from "@/lib/placement-allocation";
import { defaultSupervisors, sitePlaces } from "@/lib/placement-server";
import { createPlacementLetter, emailSupervisorCopy } from "@/lib/placement-letter-server";
import type { PlacementChoiceSource } from "@/generated/prisma/client";

export type BatchFormState = { error?: string } | undefined;

export type SkippedRow = { row: number | null; value: string; reason: string; kind: "skipped" | "warning" };

async function coordinator() {
  const session = await requireRole("COORDINATOR");
  const profile = await getCoordinatorProfileByUserId(session.user.id);
  return { session, profile };
}

async function readGrid(file: File): Promise<Cell[][]> {
  const buffer = Buffer.from(await file.arrayBuffer());
  if (/\.csv$/i.test(file.name)) {
    return Papa.parse<string[]>(buffer.toString("utf8"), { skipEmptyLines: true }).data;
  }
  return (await readSheet(buffer)) as Cell[][];
}

// Reads the uploaded list (or a whole level), works out each student's
// ranked hospitals, hands out places and saves the result as proposals for
// the coordinator to check and post. Nothing reaches students yet.
export async function createPlacementBatch(_prev: BatchFormState, formData: FormData): Promise<BatchFormState> {
  const { session, profile } = await coordinator();
  const programId = profile.programId;
  const institutionId = profile.program.institutionId;

  const source = formData.get("source") === "portal" ? "portal" : "sheet";
  const startRaw = String(formData.get("startDate") ?? "");
  const endRaw = String(formData.get("endDate") ?? "");
  const cohortId = String(formData.get("cohortId") ?? "") || null;
  const usePortalFallback = formData.get("usePortal") === "on";
  const startDate = new Date(startRaw);
  const endDate = new Date(endRaw);
  if (!startRaw || Number.isNaN(startDate.getTime())) return { error: "Enter the placement start date." };
  if (!endRaw || Number.isNaN(endDate.getTime())) return { error: "Enter the placement end date." };
  if (endDate < startDate) return { error: "The end date must be on or after the start date." };

  const cohort = cohortId ? await prisma.cohort.findFirst({ where: { id: cohortId, programId } }) : null;
  if (cohortId && !cohort) return { error: "That level wasn't found." };

  // Proposed from a placement period: its level, and only its choices.
  const preferenceCycleId = String(formData.get("preferenceCycleId") ?? "") || null;
  const cycle = preferenceCycleId
    ? await prisma.preferenceCycle.findFirst({ where: { id: preferenceCycleId, cohortId: cohort?.id ?? "", cohort: { programId } } })
    : null;
  if (preferenceCycleId && !cycle) return { error: "That placement period wasn't found." };

  const programStudents = await prisma.studentProfile.findMany({
    where: { programId },
    include: { user: { select: { name: true, email: true } } },
  });
  const sites = await prisma.clinicalSite.findMany({ where: { institutionId }, select: { id: true, name: true } });

  const skipped: SkippedRow[] = [];
  // studentId → ranked site ids from the sheet (may be empty)
  const picked = new Map<string, { sheetChoices: string[]; row: number | null }>();
  let fileName: string;

  if (source === "sheet") {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Choose the student list to upload." };
    if (!/\.(xlsx|csv)$/i.test(file.name)) return { error: "Upload an Excel (.xlsx) or CSV file." };
    if (file.size > MAX_PLACEMENT_FILE_BYTES) return { error: "The file is larger than 4 MB." };
    fileName = file.name.slice(0, 200);

    let grid: Cell[][];
    try {
      grid = await readGrid(file);
    } catch {
      return { error: "Couldn't read that file. Save it as .xlsx or .csv and try again." };
    }
    const parsed = parsePlacementSheet(grid);
    if (parsed.error) return { error: parsed.error };
    if (parsed.rows.length === 0) return { error: "The file has no student rows." };

    const byEmail = new Map(programStudents.map((s) => [s.user.email.toLowerCase(), s]));
    const byIdNumber = new Map(programStudents.map((s) => [s.studentIdNumber.toLowerCase(), s]));
    const label = (r: SheetStudentRow) => r.email || r.studentId || r.name;

    for (const r of parsed.rows) {
      const student =
        (r.email && byEmail.get(r.email)) || (r.studentId && byIdNumber.get(r.studentId.toLowerCase())) || null;
      if (!student) {
        skipped.push({ row: r.row, value: label(r), reason: "No student in your program with this email or student ID", kind: "skipped" });
        continue;
      }
      if (cohort && student.cohortId !== cohort.id) {
        skipped.push({ row: r.row, value: label(r), reason: `Not in ${cohort.name}`, kind: "skipped" });
        continue;
      }
      if (picked.has(student.id)) {
        skipped.push({ row: r.row, value: label(r), reason: "Listed twice; the first row was used", kind: "skipped" });
        continue;
      }
      const sheetChoices: string[] = [];
      for (const typed of r.choices) {
        const site = matchSite(typed, sites);
        if (!site) {
          skipped.push({ row: r.row, value: typed, reason: `Hospital not recognised for ${student.user.name}; that choice was ignored`, kind: "warning" });
        } else if (!sheetChoices.includes(site.id)) {
          sheetChoices.push(site.id);
        }
      }
      picked.set(student.id, { sheetChoices, row: r.row });
    }
  } else {
    if (!cohort) return { error: "Choose the level to place." };
    fileName = `${cohort.name} — portal preferences`;
    for (const s of programStudents.filter((s) => s.cohortId === cohort.id)) {
      picked.set(s.id, { sheetChoices: [], row: null });
    }
  }
  if (picked.size === 0) return { error: "None of the rows matched a student in your program." };

  // Students already placed for these dates, or waiting in another batch,
  // are left out rather than placed twice.
  const studentIds = [...picked.keys()];
  const [busyRotations, busyProposals] = await Promise.all([
    prisma.rotation.findMany({
      where: { studentId: { in: studentIds }, status: { not: "CANCELLED" }, startDate: { lte: endDate }, endDate: { gte: startDate } },
      include: { clinicalSite: { select: { name: true } } },
    }),
    prisma.placementProposal.findMany({
      where: { studentId: { in: studentIds }, status: "PROPOSED", batch: { startDate: { lte: endDate }, endDate: { gte: startDate } } },
    }),
  ]);
  const studentById = new Map(programStudents.map((s) => [s.id, s]));
  for (const r of busyRotations) {
    if (!picked.has(r.studentId)) continue;
    skipped.push({
      row: picked.get(r.studentId)!.row,
      value: studentById.get(r.studentId)!.user.name,
      reason: `Already placed at ${r.clinicalSite.name} for these dates`,
      kind: "skipped",
    });
    picked.delete(r.studentId);
  }
  for (const p of busyProposals) {
    if (!picked.has(p.studentId)) continue;
    skipped.push({
      row: picked.get(p.studentId)!.row,
      value: studentById.get(p.studentId)!.user.name,
      reason: "Already in another bulk placement that hasn't been posted",
      kind: "skipped",
    });
    picked.delete(p.studentId);
  }
  if (picked.size === 0) return { error: "Every student in the list is already placed for these dates." };

  // Portal preferences: the student's latest submitted wishlist. Its
  // submission time sets their priority, whichever source their choices
  // come from.
  const submissions = await prisma.preferenceSubmission.findMany({
    where: { studentId: { in: [...picked.keys()] }, ...(cycle ? { cycleId: cycle.id } : {}) },
    include: { cycle: { select: { createdAt: true } } },
  });
  const latestSubmission = new Map<string, (typeof submissions)[number]>();
  for (const s of submissions) {
    const current = latestSubmission.get(s.studentId);
    if (!current || s.cycle.createdAt > current.cycle.createdAt) latestSubmission.set(s.studentId, s);
  }
  const portalPrefs = await prisma.rotationPreference.findMany({
    where: { OR: [...latestSubmission.values()].map((s) => ({ studentId: s.studentId, cycleId: s.cycleId })) },
    orderBy: { rank: "asc" },
  });
  const portalChoices = new Map<string, string[]>();
  for (const p of portalPrefs) portalChoices.set(p.studentId, [...(portalChoices.get(p.studentId) ?? []), p.clinicalSiteId]);

  const uploadedAt = new Date();
  const plan: (AllocationStudent & { source: PlacementChoiceSource })[] = [...picked].map(([studentId, { sheetChoices }]) => {
    const portal = usePortalFallback || source === "portal" ? (portalChoices.get(studentId) ?? []) : [];
    const choices = sheetChoices.length > 0 ? sheetChoices : portal;
    const choiceSource: PlacementChoiceSource = sheetChoices.length > 0 ? "SHEET" : portal.length > 0 ? "PORTAL" : "NONE";
    const submittedAt = latestSubmission.get(studentId)?.submittedAt;
    return { studentId, choices, source: choiceSource, priorityAt: submittedAt && submittedAt < uploadedAt ? submittedAt : uploadedAt };
  });

  const allSiteIds = [...new Set(plan.flatMap((p) => p.choices))];
  const places = await sitePlaces(allSiteIds, startDate, endDate);
  const free = new Map(
    [...places].flatMap(([siteId, p]) => (p.limit === null ? [] : [[siteId, Math.max(0, p.limit - p.taken)] as const]))
  );
  const allocation = allocatePlacements(plan, free, seededRandom(randomInt(2 ** 31)));
  const supervisorsBySite = await defaultSupervisors(allSiteIds);
  const planById = new Map(plan.map((p) => [p.studentId, p]));

  const batch = await prisma.$transaction(async (tx) => {
    const created = await tx.placementBatch.create({
      data: {
        programId,
        cohortId: cohort?.id ?? null,
        preferenceCycleId: cycle?.id ?? null,
        createdById: session.user.id,
        fileName,
        startDate,
        endDate,
        skippedRows: skipped,
      },
    });
    await tx.placementProposal.createMany({
      data: allocation.map((a) => {
        const p = planById.get(a.studentId)!;
        return {
          batchId: created.id,
          studentId: a.studentId,
          clinicalSiteId: a.clinicalSiteId,
          supervisorId: a.clinicalSiteId ? (supervisorsBySite.get(a.clinicalSiteId) ?? null) : null,
          choiceSource: p.source,
          choices: p.choices,
          choiceRank: a.choiceRank,
          priorityAt: p.priorityAt,
          drawOrder: a.drawOrder,
        };
      }),
    });
    return created;
  });

  await logAudit({
    actorId: session.user.id,
    action: "PLACEMENT_BATCH_CREATED",
    entityType: "PlacementBatch",
    entityId: batch.id,
    afterData: { fileName, students: allocation.length, skipped: skipped.filter((s) => s.kind === "skipped").length },
  });
  redirect(`/coordinator/placements/${batch.id}`);
}

// A proposal in the coordinator's program that can still change.
async function openProposal(proposalId: string, programId: string) {
  return prisma.placementProposal.findFirst({
    where: { id: proposalId, status: { in: ["PROPOSED", "REMOVED"] }, batch: { programId } },
  });
}

export async function moveProposal(proposalId: string, clinicalSiteId: string | null): Promise<{ error?: string }> {
  const { profile } = await coordinator();
  const proposal = await openProposal(proposalId, profile.programId);
  if (!proposal || proposal.status !== "PROPOSED") return { error: "That placement can't be changed any more." };

  let supervisorId: string | null = null;
  if (clinicalSiteId) {
    const site = await prisma.clinicalSite.findFirst({
      where: { id: clinicalSiteId, institutionId: profile.program.institutionId },
    });
    if (!site) return { error: "Hospital not found." };
    // Join the supervisor already chosen for that hospital in this batch.
    const sibling = await prisma.placementProposal.findFirst({
      where: { batchId: proposal.batchId, clinicalSiteId, status: "PROPOSED", supervisorId: { not: null } },
    });
    supervisorId = sibling?.supervisorId ?? (await defaultSupervisors([clinicalSiteId])).get(clinicalSiteId) ?? null;
  }
  const rank = clinicalSiteId ? proposal.choices.indexOf(clinicalSiteId) : -1;
  await prisma.placementProposal.update({
    where: { id: proposal.id },
    data: { clinicalSiteId, supervisorId, choiceRank: rank >= 0 ? rank + 1 : null },
  });
  revalidatePath(`/coordinator/placements/${proposal.batchId}`);
  return {};
}

export async function setProposalRemoved(proposalId: string, removed: boolean): Promise<{ error?: string }> {
  const { profile } = await coordinator();
  const proposal = await openProposal(proposalId, profile.programId);
  if (!proposal) return { error: "That placement can't be changed any more." };
  await prisma.placementProposal.update({
    where: { id: proposal.id },
    data: { status: removed ? "REMOVED" : "PROPOSED" },
  });
  revalidatePath(`/coordinator/placements/${proposal.batchId}`);
  return {};
}

export async function setGroupSupervisor(
  batchId: string,
  clinicalSiteId: string,
  supervisorId: string
): Promise<{ error?: string }> {
  const { profile } = await coordinator();
  const [batch, supervisor] = await Promise.all([
    prisma.placementBatch.findFirst({ where: { id: batchId, programId: profile.programId } }),
    prisma.supervisorProfile.findFirst({
      where: { id: supervisorId, user: { institutionId: profile.program.institutionId } },
    }),
  ]);
  if (!batch) return { error: "Batch not found." };
  if (!supervisor) return { error: "Supervisor not found." };
  await prisma.placementProposal.updateMany({
    where: { batchId, clinicalSiteId, status: "PROPOSED" },
    data: { supervisorId },
  });
  revalidatePath(`/coordinator/placements/${batchId}`);
  return {};
}

export type PostResult = {
  error?: string;
  posted?: number;
  emailFailed?: number;
  letters?: number;
  letterEmailFailed?: number;
  letterProblem?: string;
  needsAcknowledgement?: boolean;
};

// Posts one hospital's proposals (or a single one): creates each student's
// rotation, then emails and notifies them. Posting is final; a posted
// placement is changed from the Rotations page like any other.
export async function postProposals(
  batchId: string,
  clinicalSiteId: string,
  options: { proposalId?: string; acknowledged?: boolean }
): Promise<PostResult> {
  const { session, profile } = await coordinator();
  const batch = await prisma.placementBatch.findFirst({ where: { id: batchId, programId: profile.programId } });
  if (!batch) return { error: "Batch not found." };

  const proposals = await prisma.placementProposal.findMany({
    where: {
      batchId,
      clinicalSiteId,
      status: "PROPOSED",
      ...(options.proposalId ? { id: options.proposalId } : {}),
    },
    include: {
      student: { include: { user: { select: { id: true, name: true, email: true } } } },
      supervisor: { include: { user: { select: { id: true, name: true } } } },
      clinicalSite: true,
    },
  });
  if (proposals.length === 0) return { error: "Nothing left to post here." };
  const site = proposals[0].clinicalSite!;
  const missingSupervisor = proposals.find((p) => !p.supervisor);
  if (missingSupervisor) return { error: `Choose a clinical supervisor for ${site.name} first.` };

  // A student placed some other way since the batch was made is skipped.
  const clashes = await prisma.rotation.findMany({
    where: {
      studentId: { in: proposals.map((p) => p.studentId) },
      status: { not: "CANCELLED" },
      startDate: { lte: batch.endDate },
      endDate: { gte: batch.startDate },
    },
    select: { studentId: true },
  });
  const clashing = new Set(clashes.map((c) => c.studentId));
  const toPost = proposals.filter((p) => !clashing.has(p.studentId));
  if (toPost.length === 0) return { error: "These students are already placed for these dates." };

  // The same checks as assigning a rotation by hand.
  const [requiredTypes, docs] = await Promise.all([
    prisma.requiredDocumentType.findMany({ where: { programId: profile.programId, isActive: true } }),
    prisma.complianceDocument.findMany({ where: { studentId: { in: toPost.map((p) => p.studentId) } } }),
  ]);
  const docByKey = new Map(docs.map((d) => [`${d.studentId}:${d.requiredDocumentTypeId}`, d]));
  const missingDocs = new Map(
    toPost.map((p) => [
      p.studentId,
      requiredTypes.filter((t) => !isCompliant(getEffectiveDocStatus(docByKey.get(`${p.studentId}:${t.id}`)))).map((t) => t.name),
    ])
  );
  const siteStatus = getSiteContractStatus(site);
  const siteHasIssue = isSiteContractIssue(siteStatus);
  const hasWarning = siteHasIssue || [...missingDocs.values()].some((m) => m.length > 0);
  if (hasWarning && !options.acknowledged) return { needsAcknowledgement: true };

  const now = new Date();
  const posted = await prisma.$transaction(async (tx) => {
    const done: { proposal: (typeof toPost)[number]; rotationId: string }[] = [];
    for (const p of toPost) {
      // Claim it first, so a double click can't create two rotations.
      const claimed = await tx.placementProposal.updateMany({
        where: { id: p.id, status: "PROPOSED" },
        data: { status: "POSTED", postedAt: now },
      });
      if (claimed.count === 0) continue;
      const rotation = await tx.rotation.create({
        data: {
          studentId: p.studentId,
          programId: profile.programId,
          cohortId: p.student.cohortId,
          clinicalSiteId: site.id,
          supervisorId: p.supervisorId!,
          startDate: batch.startDate,
          endDate: batch.endDate,
          status: statusForNewRotation(batch.startDate),
        },
      });
      await tx.placementProposal.update({ where: { id: p.id }, data: { rotationId: rotation.id } });
      done.push({ proposal: p, rotationId: rotation.id });
    }
    return done;
  });

  const dates = formatDateRange(batch.startDate, batch.endDate);
  for (const { proposal, rotationId } of posted) {
    const missing = missingDocs.get(proposal.studentId) ?? [];
    await logAudit({
      actorId: session.user.id,
      action: siteHasIssue || missing.length > 0 ? "ROTATION_ASSIGNED_DESPITE_WARNING" : "PLACEMENT_POSTED",
      entityType: "Rotation",
      entityId: rotationId,
      afterData: {
        placementBatchId: batch.id,
        nonCompliantDocumentTypes: missing,
        siteContractStatus: siteStatus,
        ...(siteHasIssue || missing.length > 0 ? { overrideReason: "Posted from bulk placement after the coordinator acknowledged the warning" } : {}),
      },
    });
  }

  await prisma.notification.createMany({
    data: posted.map(({ proposal, rotationId }) => ({
      userId: proposal.student.user.id,
      type: "PLACEMENT_POSTED",
      title: `You've been placed at ${site.name}`,
      body: `${dates} · Supervisor: ${proposal.supervisor!.user.name}`,
      relatedEntityType: "Rotation",
      relatedEntityId: rotationId,
    })),
  });
  // One note per supervisor, not one per student.
  const perSupervisor = new Map<string, { name: string; count: number }>();
  for (const { proposal } of posted) {
    const u = proposal.supervisor!.user;
    perSupervisor.set(u.id, { name: u.name, count: (perSupervisor.get(u.id)?.count ?? 0) + 1 });
  }
  await prisma.notification.createMany({
    data: [...perSupervisor].map(([userId, { count }]) => ({
      userId,
      type: "PLACEMENT_POSTED",
      title: `${count} student${count === 1 ? "" : "s"} placed with you at ${site.name}`,
      body: dates,
      relatedEntityType: "PlacementBatch",
      relatedEntityId: batch.id,
    })),
  });

  let emailFailed = 0;
  for (const { proposal, rotationId } of posted) {
    const result = await sendEmail({
      to: proposal.student.user.email,
      subject: `Your placement: ${site.name}`,
      html: placementPostedEmailHtml({
        studentName: proposal.student.user.name,
        siteName: site.name,
        dates,
        supervisorName: proposal.supervisor!.user.name,
        placementUrl: `${appBaseUrl()}/student/placements/${rotationId}`,
      }),
    });
    if (!result.ok) emailFailed++;
  }

  // One placement letter per supervisor posted here (normally the whole
  // group), its supervisor emailed their copy. A letter that fails leaves
  // the placements posted; it can be made from the placement page.
  const bySupervisor = new Map<string, string[]>();
  for (const { proposal, rotationId } of posted) {
    bySupervisor.set(proposal.supervisorId!, [...(bySupervisor.get(proposal.supervisorId!) ?? []), rotationId]);
  }
  let letters = 0;
  let letterEmailFailed = 0;
  let letterProblem: string | undefined;
  for (const rotationIds of bySupervisor.values()) {
    const made = await createPlacementLetter(profile.id, rotationIds);
    if ("error" in made) {
      letterProblem = made.error;
      continue;
    }
    letters++;
    if (!(await emailSupervisorCopy(made.letterId))) letterEmailFailed++;
  }

  revalidatePath(`/coordinator/placements/${batchId}`);
  revalidatePath("/coordinator");
  return { posted: posted.length, emailFailed, letters, letterEmailFailed, letterProblem };
}
