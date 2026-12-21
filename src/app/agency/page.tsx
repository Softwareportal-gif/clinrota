import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";
import { formatDate } from "@/lib/format-date";
import { regulatoryBody } from "@/lib/regulatory-bodies";
import { DashboardHeader } from "@/components/dashboard-header";
import { COUNCIL_PAGE_SIZE, councilFilterOptions, councilLetterInclude, councilLetterWhere, readCouncilFilters } from "@/lib/agency";
import { COUNCIL_DECISIONS, COUNCIL_DECISION_LABEL } from "@/lib/council-decision";

export const metadata: Metadata = { title: "Candidates" };

const field = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm";
const hours = (h: number) => (Number.isInteger(h) ? `${h}` : h.toFixed(1));

export default async function AgencyHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { session, profile } = await requireAgency();
  const filters = readCouncilFilters(await searchParams);
  const where = councilLetterWhere(profile.regulatoryBody, filters);
  const [total, letters, options] = await Promise.all([
    prisma.eligibilityLetter.count({ where }),
    prisma.eligibilityLetter.findMany({
      where,
      include: councilLetterInclude,
      orderBy: [{ createdAt: "desc" }, { reference: "asc" }],
      skip: (filters.page - 1) * COUNCIL_PAGE_SIZE,
      take: COUNCIL_PAGE_SIZE,
    }),
    councilFilterOptions(profile.regulatoryBody),
  ]);
  // Looking someone up is recorded; browsing the list isn't.
  if (filters.q) {
    await logAudit({
      actorId: session.user.id,
      action: "AGENCY_SEARCHED",
      entityType: "AgencyProfile",
      entityId: profile.id,
      afterData: { q: filters.q, results: total },
    });
  }

  const body = regulatoryBody(profile.regulatoryBody);
  const pages = Math.max(1, Math.ceil(total / COUNCIL_PAGE_SIZE));
  const query = (over: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const merged = { status: filters.status, school: filters.schoolId, exam: filters.examination, decision: filters.decision, q: filters.q, page: filters.page, ...over };
    for (const [k, v] of Object.entries(merged)) if (v !== null && v !== "" && !(k === "page" && v === 1) && !(k === "status" && v === "ISSUED")) p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Candidates" />
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
        <p className="max-w-3xl text-sm text-gray-600">
          Every letter of eligibility schools on Praxxt have issued to the {body?.name ?? "council"}. Hours and cases are those the candidate&apos;s
          clinical supervisors approved, as recorded when the letter was issued, plus any earlier training the school certified. Searches, letters opened and exports are recorded.
        </p>

        <form method="get" className="grid gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-6">
          <div className="sm:col-span-2">
            <label htmlFor="q" className="block text-sm font-medium text-gray-700">Search</label>
            <input id="q" name="q" defaultValue={filters.q ?? ""} placeholder="Name, student ID, reference or code" className={field} />
          </div>
          <div>
            <label htmlFor="school" className="block text-sm font-medium text-gray-700">School</label>
            <select id="school" name="school" defaultValue={filters.schoolId ?? ""} className={field}>
              <option value="">All schools</option>
              {options.schools.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="exam" className="block text-sm font-medium text-gray-700">Examination</label>
            <select id="exam" name="exam" defaultValue={filters.examination ?? ""} className={field}>
              <option value="">All examinations</option>
              {options.examinations.map((e) => (
                <option key={e} value={e}>{e}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="status" className="block text-sm font-medium text-gray-700">Letters</label>
            <select id="status" name="status" defaultValue={filters.status} className={field}>
              <option value="ISSUED">Issued</option>
              <option value="REVOKED">Revoked by the school</option>
            </select>
          </div>
          <div>
            <label htmlFor="decision" className="block text-sm font-medium text-gray-700">Decision</label>
            <select id="decision" name="decision" defaultValue={filters.decision ?? ""} className={field}>
              <option value="">Any</option>
              {COUNCIL_DECISIONS.map((d) => (
                <option key={d} value={d}>{COUNCIL_DECISION_LABEL[d]}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-3 sm:col-span-6">
            <button type="submit" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Show</button>
            <Link href="/agency" className="text-sm text-gray-500 hover:underline">Clear</Link>
            <a href={`/agency/export${query({ page: null })}`} className="ml-auto text-sm font-medium text-blue-600 hover:underline">
              Download as spreadsheet (CSV)
            </a>
          </div>
        </form>

        <p className="text-sm text-gray-500">
          {total} {filters.status === "REVOKED" ? "revoked " : ""}letter{total === 1 ? "" : "s"}
        </p>

        {letters.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-500">
            {filters.q || filters.schoolId || filters.examination || filters.decision ? "No letters match." : "No schools have issued letters to the council yet."}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-2">Candidate</th>
                  <th className="px-3 py-2">School</th>
                  <th className="px-3 py-2">Examination</th>
                  <th className="px-3 py-2">Clinical record</th>
                  <th className="px-3 py-2">Letter</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {letters.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 align-top">
                      <Link href={`/agency/letters/${l.id}`} className="font-medium text-blue-700 hover:underline">
                        {l.student.user.name}
                      </Link>
                      <p className="text-xs text-gray-500">{l.student.studentIdNumber}</p>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <p className="text-gray-800">{l.program.institution.name}</p>
                      <p className="text-xs text-gray-500">{l.program.name}</p>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <p className="text-gray-800">{l.examination}</p>
                      <p className="text-xs text-gray-500">Completed {formatDate(l.completedOn)}</p>
                    </td>
                    <td className="px-3 py-2 align-top text-gray-700">
                      {l.placements + l.priorPlacements} placement{l.placements + l.priorPlacements === 1 ? "" : "s"} ·{" "}
                      {hours(l.clinicalHours + l.priorHours)} h · {l.approvedCases + l.priorCases} cases
                      {l.priorPlacements + l.priorHours + l.priorCases > 0 && <p className="text-xs text-gray-500">Includes school record before Praxxt</p>}
                    </td>
                    <td className="px-3 py-2 align-top">
                      <p className="text-gray-800">{l.reference}</p>
                      <p className="text-xs text-gray-500">Issued {formatDate(l.createdAt)}</p>
                      {l.councilDecision !== "PENDING" && <p className="text-xs font-medium text-gray-700">{COUNCIL_DECISION_LABEL[l.councilDecision]}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 && (
          <nav className="flex items-center gap-3 text-sm" aria-label="Pages">
            {filters.page > 1 && <Link href={`/agency${query({ page: filters.page - 1 })}`} className="text-blue-600 hover:underline">← Previous</Link>}
            <span className="text-gray-500">Page {filters.page} of {pages}</span>
            {filters.page < pages && <Link href={`/agency${query({ page: filters.page + 1 })}`} className="text-blue-600 hover:underline">Next →</Link>}
          </nav>
        )}
      </div>
    </main>
  );
}
