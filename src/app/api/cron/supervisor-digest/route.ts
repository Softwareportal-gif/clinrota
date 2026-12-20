import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendEmail, supervisorDigestEmailHtml } from "@/lib/email";
import { appBaseUrl } from "@/lib/app-url";
import { cronAuthError } from "@/lib/cron";

// Called daily by Vercel Cron (see vercel.json). Sends a digest to every
// supervisor who has at least one log entry awaiting their review.
export async function GET(request: Request) {
  const authError = cronAuthError(request);
  if (authError) return authError;

  // Query pending entries and aggregate by supervisor in JS.
  const entries = await prisma.logEntry.findMany({
    where: { status: "SUBMITTED" },
    include: { rotation: { include: { supervisor: { include: { user: true } } } } },
  });

  const countBySupervisor = new Map<string, { user: { name: string; email: string }; count: number }>();
  for (const entry of entries) {
    const sup = entry.rotation.supervisor;
    const key = sup.userId;
    const existing = countBySupervisor.get(key);
    if (existing) {
      existing.count++;
    } else {
      countBySupervisor.set(key, { user: sup.user, count: 1 });
    }
  }

  const loginUrl = `${appBaseUrl()}/login`;
  let sent = 0;
  let failed = 0;

  for (const { user, count } of countBySupervisor.values()) {
    const result = await sendEmail({
      to: user.email,
      subject: `${count} case entr${count === 1 ? "y" : "ies"} awaiting your review on Praxxt`,
      html: supervisorDigestEmailHtml({ supervisorName: user.name, pendingCount: count, loginUrl }),
    });
    if (result.ok) sent++;
    else { failed++; console.error("[cron:digest] failed for", user.email, result.error); }
  }

  return NextResponse.json({ supervisors: countBySupervisor.size, sent, failed });
}
