import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format-date";
import { loggingClosesOn, LOGGING_GRACE_DAYS } from "@/lib/rotation-status";
import { ACCENT, BORDER, INK, TEXT_SECONDARY } from "./dashboard-sections/colors";

// Shown on "Log a case" and Timesheets when no placement is open for
// logging, saying why (not started yet, closed, or not placed) instead of
// a bare "no active rotation".
export async function NoActivePlacement({ studentId, what }: { studentId: string; what: "cases" | "hours" }) {
  const now = new Date();
  const rotations = await prisma.rotation.findMany({
    where: { studentId, status: { not: "CANCELLED" } },
    include: { clinicalSite: { select: { name: true } } },
    orderBy: { startDate: "asc" },
  });
  const upcoming = rotations.find((r) => r.startDate > now);
  const lastEnded = [...rotations].reverse().find((r) => r.startDate <= now);

  let title: string;
  let body: string;
  let href: string | null = null;
  if (upcoming) {
    title = `Your placement at ${upcoming.clinicalSite.name} starts on ${formatDate(upcoming.startDate)}`;
    body = `You can log ${what} from that day. Until then, use the time to upload your required documents.`;
    href = `/student/placements/${upcoming.id}`;
  } else if (lastEnded) {
    title = `Logging for ${lastEnded.clinicalSite.name} has closed`;
    body = `That placement ended on ${formatDate(lastEnded.endDate)}, and ${what} can be logged for up to ${LOGGING_GRACE_DAYS} days after a placement ends (until ${formatDate(
      loggingClosesOn(lastEnded)
    )}). Ask your coordinator if you need more time.`;
    href = `/student/placements/${lastEnded.id}`;
  } else {
    title = "You haven't been placed yet";
    body = `Once your coordinator posts your placement you'll get an email, and you can log ${what} from its first day.`;
  }

  return (
    <section className="rounded-2xl bg-white p-6" style={{ border: `1px solid ${BORDER}` }}>
      <h2 className="text-base font-bold" style={{ color: INK }}>{title}</h2>
      <p className="mt-1 text-sm" style={{ color: TEXT_SECONDARY }}>{body}</p>
      {href && (
        <Link href={href} className="mt-3 inline-block text-sm font-semibold" style={{ color: ACCENT }}>
          View placement →
        </Link>
      )}
    </section>
  );
}
