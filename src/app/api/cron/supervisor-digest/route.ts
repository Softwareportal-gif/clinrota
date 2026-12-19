import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendEmail, supervisorDigestEmailHtml } from "@/lib/email";
import { appBaseUrl } from "@/lib/app-url";

// Called nightly by Vercel Cron (see vercel.json). Sends a digest to every
// supervisor who has at least one log entry awaiting their review.
// Protected by a shared secret — the cron job includes it in the Authorization
// header so random callers can't trigger a mass email.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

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
