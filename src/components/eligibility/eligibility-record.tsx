import { prisma } from "@/lib/prisma";
import { hoursText } from "@/lib/eligibility";
import { studentReadiness } from "@/lib/eligibility-server";
import { regulatoryBody } from "@/lib/regulatory-bodies";
import { COUNCIL_DECISION_LABEL } from "@/lib/council-decision";
import { formatDate } from "@/lib/format-date";
import { PriorRecordForm } from "./prior-record-form";

function today(): Date {
  return new Date();
}

// A student's path to an eligibility letter: what's done, what's missing,
// the school-certified earlier training and the letters issued, with the
// council's answer. Staff (`editable`) can record the earlier training.
export async function EligibilityRecord({
  studentId,
  editable,
  pdfBase,
}: {
  studentId: string;
  editable: boolean;
  pdfBase: string;
}) {
  const [r, student, letters] = await Promise.all([
    studentReadiness(studentId, today()),
    prisma.studentProfile.findUniqueOrThrow({
      where: { id: studentId },
      select: { priorPlacements: true, priorHours: true, priorCases: true, priorNote: true, priorRecordedAt: true, program: { select: { regulatoryBody: true } } },
    }),
    prisma.eligibilityLetter.findMany({ where: { studentId }, orderBy: { createdAt: "desc" } }),
  ]);
  if (!r) return null;
  const x = r.readiness;
  const council = regulatoryBody(student.program.regulatoryBody ?? "");
  const hasPrior = x.prior.placements > 0 || x.prior.hours > 0 || x.prior.cases > 0;
  const checks: { label: string; done: boolean; detail: string }[] = [
    {
      label: "Placements finished",
      done: x.placements > 0 && x.finished === x.placements,
      detail: x.placements === 0 ? "None recorded yet" : `${x.finished} of ${x.placements}`,
    },
    {
      label: "Clinical hours approved",
      done: x.hours >= x.requiredHours && (x.requiredHours > 0 || x.hours > 0),
      detail: x.requiredHours > 0 ? `${hoursText(x.hours)} of ${hoursText(x.requiredHours)}` : hoursText(x.hours),
    },
    {
      label: "Cases approved",
      done: x.cases >= x.requiredCases && (x.requiredCases > 0 || x.cases > 0),
      detail: x.requiredCases > 0 ? `${x.cases} of ${x.requiredCases}` : String(x.cases),
    },
    {
      label: "Supervisor evaluations",
      done: x.missingEvaluations === 0 && x.finished > 0,
      detail: x.missingEvaluations === 0 ? "All submitted" : `${x.missingEvaluations} missing`,
    },
  ];
  const issued = letters.find((l) => l.status === "ISSUED");

  return (
    <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-gray-900">Eligibility for the licensing examination</h2>
        <p className="text-xs text-gray-500">{council ? council.name : "Council not set for this programme"}</p>
      </div>

      <ul className="space-y-2">
        {checks.map((c) => (
          <li key={c.label} className="flex items-start gap-2 text-sm">
            <span
              aria-hidden="true"
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white ${c.done ? "bg-green-600" : "border border-gray-300 bg-white"}`}
            >
              {c.done && (
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="h-2.5 w-2.5">
                  <path d="m3.5 8.5 3 3 6-7" />
                </svg>
              )}
            </span>
            <span>
              <span className="font-medium text-gray-900">{c.label}</span>
              <span className="text-gray-500"> · {c.detail}</span>
              <span className="sr-only">{c.done ? " (done)" : " (not yet)"}</span>
            </span>
          </li>
        ))}
      </ul>
      {issued ? (
        <p className="text-sm text-green-700">Letter issued.</p>
      ) : x.issues.length === 0 ? (
        <p className="text-sm text-green-700">The clinical record is complete. The academic coordinator can issue the letter.</p>
      ) : (
        <p className="text-sm text-gray-600">Still to do: {x.issues.join("; ")}.</p>
      )}

      {(hasPrior || editable) && (
        <div className="border-t border-gray-100 pt-4">
          <h3 className="text-sm font-semibold text-gray-900">Training before Praxxt</h3>
          <p className="mb-2 text-xs text-gray-500">
            Clinical training completed before the school used Praxxt, certified by the school. It counts towards eligibility and is shown
            separately on the letter.
          </p>
          {editable ? (
            <PriorRecordForm
              studentId={studentId}
              values={{ placements: student.priorPlacements, hours: student.priorHours, cases: student.priorCases, note: student.priorNote }}
            />
          ) : (
            <p className="text-sm text-gray-700">
              {student.priorPlacements} placement{student.priorPlacements === 1 ? "" : "s"} · {hoursText(student.priorHours)} hours ·{" "}
              {student.priorCases} case{student.priorCases === 1 ? "" : "s"}
              {student.priorNote ? ` · ${student.priorNote}` : ""}
            </p>
          )}
        </div>
      )}

      {letters.length > 0 && (
        <div className="border-t border-gray-100 pt-4">
          <h3 className="mb-2 text-sm font-semibold text-gray-900">Letters</h3>
          <ul className="space-y-2">
            {letters.map((l) => (
              <li key={l.id} className="text-sm">
                <a href={`${pdfBase}/${l.id}/pdf`} target="_blank" rel="noreferrer" className="font-medium text-blue-700 hover:underline">
                  {l.reference}
                </a>
                <span className="text-gray-500">
                  {" "}
                  · {l.examination} · {formatDate(l.createdAt)}
                </span>
                {l.status === "REVOKED" ? (
                  <p className="text-xs text-red-700">Revoked{l.revokeReason ? `: ${l.revokeReason}` : ""}</p>
                ) : (
                  <p className="text-xs text-gray-700">
                    {COUNCIL_DECISION_LABEL[l.councilDecision]}
                    {l.councilNote ? ` · ${l.councilNote}` : ""}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
