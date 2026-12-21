import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { noticeEmailHtml, sendEmail } from "@/lib/email";
import { appBaseUrl } from "@/lib/app-url";
import { cronAuthError } from "@/lib/cron";
import { regulatoryBody } from "@/lib/regulatory-bodies";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Called weekly by Vercel Cron (see vercel.json). Tells each council's staff
// how many eligibility letters schools issued to it in the past week, by
// school and examination. Councils with nothing new get no email.
export async function GET(request: Request) {
  const authError = cronAuthError(request);
  if (authError) return authError;

  const since = new Date(Date.now() - WEEK_MS);
  const letters = await prisma.eligibilityLetter.findMany({
    where: { createdAt: { gte: since }, status: "ISSUED" },
    select: { regulatoryBody: true, examination: true, program: { select: { institution: { select: { name: true } } } } },
  });
  const byCouncil = new Map<string, Map<string, number>>();
  for (const l of letters) {
    const key = `${l.program.institution.name} · ${l.examination}`;
    const groups = byCouncil.get(l.regulatoryBody) ?? new Map<string, number>();
    groups.set(key, (groups.get(key) ?? 0) + 1);
    byCouncil.set(l.regulatoryBody, groups);
  }

  let sent = 0;
  let failed = 0;
  for (const [code, groups] of byCouncil) {
    const staff = await prisma.user.findMany({
      where: { role: "AGENCY", isActive: true, agencyProfile: { regulatoryBody: code } },
      select: { name: true, email: true },
    });
    const total = [...groups.values()].reduce((a, b) => a + b, 0);
    const body = regulatoryBody(code);
    const list = [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}: ${n}`);
    for (const u of staff) {
      const result = await sendEmail({
        to: u.email,
        subject: `${body?.short ?? "Council"}: ${total} new eligibility letter${total === 1 ? "" : "s"} this week`,
        html: noticeEmailHtml({
          heading: `${total} new eligibility letter${total === 1 ? "" : "s"}`,
          greetingName: u.name,
          paragraphs: [`Schools on Praxxt issued these letters to the ${body?.name ?? "council"} in the past seven days:`],
          list,
          button: { label: "Open the candidate list", url: `${appBaseUrl()}/agency` },
        }),
      });
      if (result.ok) sent++;
      else failed++;
    }
  }
  return NextResponse.json({ councils: byCouncil.size, sent, failed });
}
