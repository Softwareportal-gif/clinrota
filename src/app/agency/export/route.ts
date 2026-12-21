import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";
import { councilCsv, councilLetterInclude, councilLetterWhere, readCouncilFilters } from "@/lib/agency";

export const runtime = "nodejs";

const MAX_ROWS = 10000;

// The candidate list as a spreadsheet, with the same filters as the page.
export async function GET(request: Request) {
  const { session, profile } = await requireAgency();
  const filters = readCouncilFilters(Object.fromEntries(new URL(request.url).searchParams));
  const letters = await prisma.eligibilityLetter.findMany({
    where: councilLetterWhere(profile.regulatoryBody, filters),
    include: councilLetterInclude,
    orderBy: [{ createdAt: "desc" }, { reference: "asc" }],
    take: MAX_ROWS,
  });
  await logAudit({
    actorId: session.user.id,
    action: "AGENCY_EXPORTED",
    entityType: "AgencyProfile",
    entityId: profile.id,
    afterData: { status: filters.status, schoolId: filters.schoolId, examination: filters.examination, decision: filters.decision, q: filters.q, rows: letters.length },
  });
  const day = new Date().toISOString().slice(0, 10);
  return new Response("\uFEFF" + councilCsv(letters), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${profile.regulatoryBody}-eligibility-letters-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
