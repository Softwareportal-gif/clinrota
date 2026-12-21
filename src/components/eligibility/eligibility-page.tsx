import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { programmeReadiness } from "@/lib/eligibility-server";
import { regulatoryBody } from "@/lib/regulatory-bodies";
import { toDateInputValue } from "@/lib/format-date";
import { hoursText } from "@/lib/eligibility";
import { COUNCIL_DECISION_LABEL } from "@/lib/council-decision";
import { IssueForm, type Row } from "./issue-form";

// Kept out of the component, as react-hooks/purity flags new Date() inside it.
function today(): Date {
  return new Date();
}

// The eligibility page, shared by the academic coordinator's portal and a
// clinical coordinator allowed to issue letters.
export async function EligibilityPage({
  programId,
  basePath,
  studentBase,
  level,
}: {
  programId: string;
  basePath: string;
  // Where a student's record opens, e.g. /academic/students.
  studentBase: string;
  level: string | undefined;
}) {
  const [cohorts, unplaced, program] = await Promise.all([
    prisma.cohort.findMany({
      where: { programId },
      orderBy: [{ endDate: "desc" }, { name: "asc" }],
      select: { id: true, name: true, academicYear: true },
    }),
    prisma.studentProfile.count({ where: { programId, cohortId: null, user: { isActive: true } } }),
    prisma.program.findUniqueOrThrow({ where: { id: programId }, select: { regulatoryBody: true } }),
  ]);
  // "none": students not yet put in a level, so they're never left out.
  const cohortId =
    level === "none" && unplaced > 0 ? "none" : level && cohorts.some((c) => c.id === level) ? level : (cohorts[0]?.id ?? (unplaced > 0 ? "none" : null));
  const students = cohortId ? await programmeReadiness(programId, cohortId, today()) : [];
  const body = regulatoryBody(program.regulatoryBody ?? "");
  const [last, sittings] = await Promise.all([
    prisma.eligibilityLetter.findFirst({ where: { programId }, orderBy: { createdAt: "desc" } }),
    body
      ? prisma.examinationSitting.findMany({ where: { regulatoryBody: body.code, isOpen: true }, orderBy: { createdAt: "desc" }, select: { id: true, name: true } })
      : Promise.resolve([]),
  ]);

  const rows: Row[] = students.map((s) => ({
    id: s.id,
    name: s.name,
    studentIdNumber: s.studentIdNumber,
    cohortName: s.cohortName,
    placements: `${s.readiness.finished} of ${s.readiness.placements} finished`,
    hours: s.readiness.requiredHours > 0 ? `${hoursText(s.readiness.hours)} / ${hoursText(s.readiness.requiredHours)}` : hoursText(s.readiness.hours),
    cases: s.readiness.requiredCases > 0 ? `${s.readiness.cases} / ${s.readiness.requiredCases}` : String(s.readiness.cases),
    issues: s.readiness.issues,
    prior: s.readiness.prior.placements > 0 || s.readiness.prior.hours > 0 || s.readiness.prior.cases > 0,
    letter: s.letter
      ? {
          id: s.letter.id,
          reference: s.letter.reference,
          body: regulatoryBody(s.letter.regulatoryBody)?.short ?? s.letter.regulatoryBody,
          decision: s.letter.councilDecision === "PENDING" ? null : COUNCIL_DECISION_LABEL[s.letter.councilDecision],
          decisionNote: s.letter.councilNote,
        }
      : null,
  }));
  const issuedCount = rows.filter((r) => r.letter).length;

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Eligibility letters" />
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
        <p className="max-w-2xl text-sm text-gray-600">
          Issue a letter of eligibility to each student who has completed the programme. The council sees only students with an issued
          letter, and can check any letter at praxxt.com/verify. Hours and cases count only what supervisors approved, plus any
          earlier training the school recorded on the student&apos;s record.
        </p>
        {!body && (
          <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            This programme has no licensing council yet. Ask your school administrator to set it under Programmes before issuing letters.
          </p>
        )}

        {cohorts.length === 0 && unplaced === 0 ? (
          <p className="text-sm text-gray-500">No students in this programme yet.</p>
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
              {unplaced > 0 && (
                <Link
                  href={`${basePath}?level=none`}
                  className={`rounded-full border px-3 py-1 text-sm ${
                    cohortId === "none" ? "border-blue-600 bg-blue-600 text-white" : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  }`}
                >
                  No level ({unplaced})
                </Link>
              )}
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
                council={body ? body.name : null}
                sittings={sittings}
                defaults={{
                  sittingId: sittings.find((x) => x.id === last?.sittingId)?.id ?? sittings[0]?.id ?? "",
                  examination: last?.examination ?? "",
                  completedOn: toDateInputValue(last?.completedOn ?? today()),
                }}
                pdfBase={`${basePath}/letters`}
                studentBase={studentBase}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}
