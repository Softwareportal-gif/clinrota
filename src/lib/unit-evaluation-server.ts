import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail, unitEvaluationRequestEmailHtml, type SendEmailResult } from "@/lib/email";
import { formatDate } from "@/lib/format-date";
import { dayEnd, dayStart, formatPeriod } from "@/lib/unit-evaluation";
import { isValidToken, tokenRequestId, unitEvaluationUrl } from "@/lib/unit-evaluation-token";

type RequestScope = { rotationId: string; unitName: string; periodStart: Date; periodEnd: Date };

// The logbook entries a unit evaluation covers: cases the student logged on
// that unit (LogEntry.wardName, ignoring case) during the period.
export function unitEntriesWhere(request: RequestScope): Prisma.LogEntryWhereInput {
  return {
    rotationId: request.rotationId,
    wardName: { equals: request.unitName, mode: "insensitive" },
    occurredAt: { gte: dayStart(request.periodStart), lte: dayEnd(request.periodEnd) },
  };
}

export async function sendUnitEvaluationEmail(requestId: string, isReminder: boolean): Promise<SendEmailResult> {
  const request = await prisma.unitEvaluationRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: { student: { include: { user: { select: { name: true } } } }, rotation: { include: { clinicalSite: true } } },
  });
  const studentName = request.student.user.name;
  return sendEmail({
    to: request.evaluatorEmail,
    subject: isReminder
      ? `Reminder: please evaluate ${studentName} (${request.unitName})`
      : `Please evaluate ${studentName} — ${request.unitName}`,
    html: unitEvaluationRequestEmailHtml({
      evaluatorName: request.evaluatorName,
      studentName,
      unitName: request.unitName,
      siteName: request.rotation.clinicalSite.name,
      periodLabel: formatPeriod(request.periodStart, request.periodEnd),
      url: unitEvaluationUrl(request),
      expiresLabel: formatDate(request.expiresAt),
      isReminder,
    }),
  });
}

// The request a link points at, or null when the link is malformed, forged
// or retired (the evaluator's email was changed since it was sent).
export async function findRequestByToken(token: string) {
  const id = tokenRequestId(token);
  if (!id) return null;
  const request = await prisma.unitEvaluationRequest.findUnique({ where: { id } });
  if (!request || !isValidToken(token, request)) return null;
  return request;
}
