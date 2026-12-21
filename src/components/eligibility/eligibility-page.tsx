import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { programmeReadiness } from "@/lib/eligibility-server";
import { REGULATORY_BODIES, regulatoryBody } from "@/lib/regulatory-bodies";
import { toDateInputValue } from "@/lib/format-date";
import { IssueForm, type Row } from "./issue-form";

const hoursText = (h: number) => (Number.isInteger(h) ? `${h}` : h.toFixed(1));

// Kept out of the component, as react-hooks/purity flags new Date() inside it.
function today(): Date {
  return new Date();
}

// The eligibility page, shared by the academic coordinator's portal and a
// clinical coordinator allowed to issue letters.
export async function EligibilityPage({
  programId,
  basePath,
  level,
}: {
  programId: string;
  basePath: string;
  level: string | undefined;
}) {
  const cohorts = await prisma.cohort.findMany({
    where: { programId },
    orderBy: [{ endDate: "desc" }, { name: "asc" }],
    select: { id: true, name: true, academicYear: true },
  });
  const cohortId = level && cohorts.some((c) => c.id === level) ? level : (cohorts[0]?.id ?? null);
  const students = cohortId ? await programmeReadiness(programId, cohortId, today()) : [];
  const last = await prisma.eligibilityLetter.findFirst({ where: { programId }, orderBy: { createdAt: "desc" } });

  const rows: Row[] = students.map((s) => ({
    id: s.id,
    name: s.name,
    studentIdNumber: s.studentIdNumber,
    cohortName: s.cohortName,
    placements: `${s.readiness.finished} of ${s.readiness.placements} finished`,
    hours: s.readiness.requiredHours > 0 ? `${hoursText(s.readiness.hours)} / ${hoursText(s.readiness.requiredHours)}` : hoursText(s.readiness.hours),
    cases: s.readiness.requiredCases > 0 ? `${s.readiness.cases} / ${s.readiness.requiredCases}` : String(s.readiness.cases),
    issues: s.readiness.issues,
    letter: s.letter
      ? { id: s.letter.id, reference: s.letter.reference, body: regulatoryBody(s.letter.regulatoryBody)?.short ?? s.letter.regulatoryBody }
      : null,
  }));
  const issuedCount = rows.filter((r) => r.letter).length;

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Eligibility letters" />
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
        <p className="max-w-2xl text-sm text-gray-600">
          Issue a letter of eligibility to each student who has completed the programme. The council sees only students with an issued
          letter, and can check any letter at praxxt.com/verify. Hours and cases count only what supervisors approved.
        </p>

        {cohorts.length === 0 ? (
          <p className="text-sm text-gray-500">No levels in this programme yet.</p>
        ) : (
          <>
            <nav className="flex flex-wrap gap-2" aria-label="Levels">
              {cohorts.map((c) => (
                <Link
                  key={c.id}
                  href={`${basePath}?level=${c.id}`}
                  className={`rounded-full border px-3 py-1 text-sm ${
                    c.id === cohortId ? "border-blue-600 bg-blue-600 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  {c.name} · {c.academicYear}
                </Link>
              ))}
            </nav>
            <p className="text-sm text-gray-500">
              {rows.length} student{rows.length === 1 ? "" : "s"} · {issuedCount} issued
            </p>
            {rows.length === 0 ? (
              <p className="text-sm text-gray-500">No students in this level.</p>
            ) : (
              <IssueForm
                key={cohortId}
                rows={rows}
                bodies={REGULATORY_BODIES.map((b) => ({ code: b.code, name: b.name }))}
                defaults={{
                  regulatoryBody: last?.regulatoryBody ?? REGULATORY_BODIES[0].code,
                  examination: last?.examination ?? "",
                  completedOn: toDateInputValue(last?.completedOn ?? today()),
                }}
                pdfBase={`${basePath}/letters`}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}
