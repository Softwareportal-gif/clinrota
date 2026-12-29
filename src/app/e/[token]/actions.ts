"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { refreshRotationScoreQuietly } from "@/lib/scoring";
import { consume, ipFrom, LIMITS } from "@/lib/rate-limit";
import {
  namesDiffer,
  parseDraft,
  normalizePin,
  UNIT_EVALUATION_ITEMS,
  UNIT_EVALUATION_SCALE,
} from "@/lib/unit-evaluation";
import { findRequestByToken, unitEntriesWhere } from "@/lib/unit-evaluation-server";
import { coordinatesAny } from "@/lib/coordinator";

export type SubmitUnitEvaluationState = { error?: string } | undefined;

const MIN_LEVEL = UNIT_EVALUATION_SCALE[0].value;
const MAX_LEVEL = UNIT_EVALUATION_SCALE[UNIT_EVALUATION_SCALE.length - 1].value;

function text(formData: FormData, key: string, max: number): string {
  return String(formData.get(key) ?? "").trim().slice(0, max);
}

// Public — the signed link in `token` is the only credential, so every
// check (signature, status, ownership of each entry) happens here.
export async function submitUnitEvaluation(
  token: string,
  _prev: SubmitUnitEvaluationState,
  formData: FormData
): Promise<SubmitUnitEvaluationState> {
  const h = await headers();
  const ip = ipFrom(h.get("x-forwarded-for"));
  const userAgent = (h.get("user-agent") ?? "").slice(0, 300);
  if (!(await consume(`unit-eval-submit:${ip}`, LIMITS.unitEvaluationSubmit))) {
    return { error: "Too many attempts from this network. Try again in an hour." };
  }

  const request = await findRequestByToken(token);
  if (!request) return { error: "This link isn't valid." };
  const status = request.status;
  if (status === "COMPLETED") redirect(`/e/${token}`);
  if (status !== "PENDING") return { error: "This evaluation can no longer be submitted." };

  const fullName = text(formData, "fullName", 100);
  const rank = text(formData, "rank", 100);
  const pin = text(formData, "pin", 30);
  const comments = text(formData, "comments", 4000);
  if (fullName.length < 2) return { error: "Enter your full name." };
  if (rank.length < 2) return { error: "Enter your rank or position." };
  if (!/^[A-Za-z0-9][A-Za-z0-9 /-]{2,29}$/.test(pin)) return { error: "Enter your professional licence number." };
  if (formData.get("attest") !== "on") return { error: "Tick the confirmation box to submit." };

  const ratings: Record<string, number> = {};
  for (const item of UNIT_EVALUATION_ITEMS) {
    const level = Number(formData.get(`rating_${item.key}`));
    if (!Number.isInteger(level) || level < MIN_LEVEL || level > MAX_LEVEL) {
      return { error: `Rate "${item.label}".` };
    }
    ratings[item.key] = level;
  }

  // Only entries the evaluator saw (posted ids) that are still waiting and
  // really belong to this unit and period — never whatever ids are posted.
  const postedIds = formData.getAll("entryIds").map(String);
  const entries = postedIds.length
    ? await prisma.logEntry.findMany({
        where: { ...unitEntriesWhere(request), id: { in: postedIds }, status: "SUBMITTED", studentId: request.studentId },
        select: { id: true, caseTitle: true },
      })
    : [];
  const decisions: { id: string; approve: boolean; comment: string }[] = [];
  for (const entry of entries) {
    const decision = formData.get(`decision_${entry.id}`);
    const comment = text(formData, `comment_${entry.id}`, 2000);
    if (decision !== "approve" && decision !== "revise") return { error: `Approve or return "${entry.caseTitle}".` };
    if (decision === "revise" && !comment) return { error: `Say what to correct in "${entry.caseTitle}".` };
    decisions.push({ id: entry.id, approve: decision === "approve", comment });
  }

  const flags: string[] = [];
  if (request.requestIp && request.requestIp === ip && request.requestUserAgent === userAgent) {
    flags.push("SAME_DEVICE_AS_STUDENT");
  }
  if (namesDiffer(fullName, request.evaluatorName)) flags.push("NAME_DIFFERS");
  const normalizedPin = normalizePin(pin);
  const pinElsewhere = await prisma.unitEvaluationRequest.findFirst({
    where: {
      status: "COMPLETED",
      evaluatorPin: normalizedPin,
      NOT: { evaluatorEmail: { equals: request.evaluatorEmail, mode: "insensitive" } },
    },
    select: { id: true },
  });
  if (pinElsewhere) flags.push("PIN_USED_BY_OTHER_EMAIL");

  const now = new Date();
  const decided = await prisma.$transaction(async (tx) => {
    // Conditional on still PENDING with this link version, so a double
    // submit or a link retired meanwhile can't complete it twice.
    const claimed = await tx.unitEvaluationRequest.updateMany({
      where: { id: request.id, status: "PENDING", linkVersion: request.linkVersion },
      data: {
        status: "COMPLETED",
        completedAt: now,
        evaluatorFullName: fullName,
        evaluatorRank: rank,
        evaluatorPin: normalizedPin,
        ratings,
        comments: comments || null,
        submitIp: ip,
        submitUserAgent: userAgent,
        flags,
        draft: Prisma.DbNull,
        draftSavedAt: null,
      },
    });
    if (claimed.count === 0) return null;

    let approved = 0;
    let returned = 0;
    for (const d of decisions) {
      const moved = await tx.logEntry.updateMany({
        where: { id: d.id, status: "SUBMITTED" },
        data: { status: d.approve ? "APPROVED" : "NEEDS_REVISION" },
      });
      if (moved.count === 0) continue;
      const review = {
        supervisorId: null,
        unitEvaluationRequestId: request.id,
        decision: d.approve ? ("APPROVED" as const) : ("NEEDS_REVISION" as const),
        comments: d.comment || null,
        attested: true,
        reviewedAt: now,
      };
      await tx.supervisorReview.upsert({
        where: { logEntryId: d.id },
        create: { id: randomUUID(), logEntryId: d.id, ...review },
        update: review,
      });
      if (d.approve) approved++;
      else returned++;
    }
    return { approved, returned };
  });
  if (!decided) redirect(`/e/${token}`);

  const rotation = await prisma.rotation.findUniqueOrThrow({
    where: { id: request.rotationId },
    include: { supervisor: { select: { userId: true } }, student: { include: { user: { select: { id: true, name: true } } } } },
  });
  const studentName = rotation.student.user.name;
  const caseSummary =
    decided.approved + decided.returned > 0
      ? ` ${decided.approved} case${decided.approved === 1 ? "" : "s"} approved, ${decided.returned} returned for correction.`
      : "";

  const notifications = [
    {
      userId: rotation.student.user.id,
      type: "UNIT_EVALUATION_COMPLETED",
      title: `${request.unitName} evaluation completed`,
      body: `${fullName} completed your ${request.unitName} evaluation.${caseSummary}`,
    },
    {
      userId: rotation.supervisor.userId,
      type: "UNIT_EVALUATION_COMPLETED",
      title: `Unit evaluation for ${studentName}`,
      body: `${fullName} (${rank}) evaluated ${studentName} on ${request.unitName}.`,
    },
  ];
  if (flags.length > 0) {
    const coordinators = await prisma.coordinatorProfile.findMany({
      where: { ...coordinatesAny([rotation.programId]), user: { role: "COORDINATOR", isActive: true } },
      select: { userId: true },
    });
    for (const c of coordinators) {
      notifications.push({
        userId: c.userId,
        type: "UNIT_EVALUATION_FLAGGED",
        title: `Unit evaluation to check: ${studentName}`,
        body: `${request.unitName} evaluation by ${fullName} was flagged for a check.`,
      });
    }
  }
  await prisma.notification.createMany({
    data: notifications.map((n) => ({ ...n, relatedEntityType: "UnitEvaluationRequest", relatedEntityId: request.id })),
  });

  // The ward evaluation and the cases it approved both count towards the score.
  await refreshRotationScoreQuietly(request.rotationId);

  redirect(`/e/${token}`);
}

export type SaveDraftResult = { ok: true; savedAt: string } | { ok: false; error: string };

// Saves what the evaluator has entered so far, so reopening the link later
// (even on another phone) picks up where they stopped. Nothing here is
// final: submitUnitEvaluation checks everything again.
export async function saveUnitEvaluationDraft(token: string, draft: unknown): Promise<SaveDraftResult> {
  const request = await findRequestByToken(token);
  if (!request || request.status !== "PENDING") return { ok: false, error: "closed" };
  if (!(await consume(`unit-eval-draft:${request.id}`, LIMITS.unitEvaluationDraft))) {
    return { ok: false, error: "busy" };
  }
  const parsed = parseDraft(draft);
  if (!parsed) return { ok: false, error: "invalid" };

  const savedAt = new Date();
  const saved = await prisma.unitEvaluationRequest.updateMany({
    where: { id: request.id, status: "PENDING", linkVersion: request.linkVersion },
    data: { draft: parsed, draftSavedAt: savedAt },
  });
  return saved.count === 1 ? { ok: true, savedAt: savedAt.toISOString() } : { ok: false, error: "closed" };
}
