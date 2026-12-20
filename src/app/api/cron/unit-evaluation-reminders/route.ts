import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cronAuthError } from "@/lib/cron";
import { openRequestWhere, REMINDER_AFTER_HOURS } from "@/lib/unit-evaluation";
import { sendUnitEvaluationEmail } from "@/lib/unit-evaluation-server";

// Called daily by Vercel Cron (see vercel.json). One reminder per link, sent
// once it has waited REMINDER_AFTER_HOURS without being used.
export async function GET(request: Request) {
  const authError = cronAuthError(request);
  if (authError) return authError;

  const due = await prisma.unitEvaluationRequest.findMany({
    where: {
      ...openRequestWhere(),
      reminderSentAt: null,
      lastSentAt: { lt: new Date(Date.now() - REMINDER_AFTER_HOURS * 60 * 60 * 1000) },
    },
    select: { id: true },
    take: 200,
  });

  let sent = 0;
  let failed = 0;
  for (const { id } of due) {
    const result = await sendUnitEvaluationEmail(id, true);
    if (result.ok) {
      await prisma.unitEvaluationRequest.update({ where: { id }, data: { reminderSentAt: new Date() } });
      sent++;
    } else {
      failed++;
    }
  }

  return NextResponse.json({ due: due.length, sent, failed });
}
