"use client";

import { startTransition, useActionState, useState, useTransition } from "react";
import { issueEligibilityLetters, revokeEligibilityLetter, type IssueState } from "./actions";

export type Row = {
  id: string;
  name: string;
  studentIdNumber: string;
  cohortName: string | null;
  hours: string;
  cases: string;
  placements: string;
  issues: string[];
  // Has school-certified training from before Praxxt.
  prior: boolean;
  letter: { id: string; reference: string; body: string; decision: string | null; decisionNote: string | null } | null;
};

const field = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm";

export function IssueForm({
  rows,
  council,
  sittings,
  defaults,
  pdfBase,
  studentBase,
}: {
  rows: Row[];
  council: string | null;
  sittings: { id: string; name: string }[];
  defaults: { sittingId: string; examination: string; completedOn: string };
  pdfBase: string;
  studentBase: string;
}) {
  const [state, action, pending] = useActionState<IssueState, FormData>(issueEligibilityLetters, undefined);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const open = rows.filter((r) => !r.letter);
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allReady = open.filter((r) => r.issues.length === 0).map((r) => r.id);
  // Students issued a letter drop out of the selection.
  const count = open.filter((r) => selected.has(r.id)).length;

  return (
    // Submitted by hand rather than with action={...}: a form action resets
    // the form afterwards, which would untick the boxes and clear the fields
    // the coordinator still needs when asked to confirm.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-3">
        <div>
          <p className="block text-sm font-medium text-gray-700">Council</p>
          <p className="mt-1 py-2 text-sm text-gray-900">{council ?? "Not set"}</p>
        </div>
        <div>
          <label htmlFor="examination" className="block text-sm font-medium text-gray-700">Examination</label>
          {sittings.length > 0 ? (
            <select id="examination" name="sittingId" defaultValue={defaults.sittingId} className={field}>
              {sittings.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          ) : (
            <input id="examination" name="examination" required defaultValue={defaults.examination} placeholder="Licensure Examination, May 2027" className={field} />
          )}
        </div>
        <div>
          <label htmlFor="completedOn" className="block text-sm font-medium text-gray-700">Completed the programme on</label>
          <input id="completedOn" name="completedOn" type="date" required defaultValue={defaults.completedOn} className={field} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button type="button" onClick={() => setSelected(new Set(allReady))} className="font-medium text-blue-600 hover:underline">
          Tick everyone ready ({allReady.length})
        </button>
        <button type="button" onClick={() => setSelected(new Set())} className="text-gray-500 hover:underline">
          Clear
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="w-8 px-3 py-2" />
              <th className="px-3 py-2">Student</th>
              <th className="px-3 py-2">Placements</th>
              <th className="px-3 py-2">Hours</th>
              <th className="px-3 py-2">Cases</th>
              <th className="px-3 py-2">Record</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r) => (
              <tr key={r.id} className={selected.has(r.id) ? "bg-blue-50" : undefined}>
                <td className="px-3 py-2 align-top">
                  {!r.letter && (
                    <input
                      type="checkbox"
                      name="studentId"
                      value={r.id}
                      checked={selected.has(r.id)}
                      onChange={() => toggle(r.id)}
                      aria-label={`Issue a letter for ${r.name}`}
                    />
                  )}
                </td>
                <td className="px-3 py-2 align-top">
                  <a href={`${studentBase}/${r.id}`} className="font-medium text-gray-900 hover:text-blue-700 hover:underline">
                    {r.name}
                  </a>
                  <p className="text-xs text-gray-500">{[r.studentIdNumber, r.cohortName].filter(Boolean).join(" · ")}</p>
                  {r.prior && <p className="text-xs text-gray-500">Includes training before Praxxt</p>}
                </td>
                <td className="px-3 py-2 align-top text-gray-700">{r.placements}</td>
                <td className="px-3 py-2 align-top text-gray-700">{r.hours}</td>
                <td className="px-3 py-2 align-top text-gray-700">{r.cases}</td>
                <td className="px-3 py-2 align-top">
                  {r.letter ? (
                    <div className="space-y-1">
                      <a href={`${pdfBase}/${r.letter.id}/pdf`} target="_blank" rel="noreferrer" className="font-medium text-green-700 hover:underline">
                        Issued · {r.letter.body} · {r.letter.reference}
                      </a>
                      {r.letter.decision && (
                        <p className="text-xs text-gray-700">
                          Council: <span className="font-medium">{r.letter.decision}</span>
                          {r.letter.decisionNote ? ` · ${r.letter.decisionNote}` : ""}
                        </p>
                      )}
                      <RevokeButton letterId={r.letter.id} />
                    </div>
                  ) : r.issues.length === 0 ? (
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">Ready</span>
                  ) : (
                    <ul className="space-y-0.5 text-xs text-amber-700">
                      {r.issues.map((i) => (
                        <li key={i}>{i}</li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {state?.needsAcknowledgement && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">These students&apos; clinical records aren&apos;t complete:</p>
          <ul className="mt-1 list-disc pl-5">
            {state.needsAcknowledgement.map((n) => (
              <li key={n.name}>
                {n.name}: {n.issues.join("; ")}
              </li>
            ))}
          </ul>
          <label className="mt-2 flex items-start gap-2">
            <input type="checkbox" name="acknowledged" className="mt-0.5" />
            <span>I&apos;ve checked their records and they are eligible. Issue their letters anyway (this is recorded).</span>
          </label>
        </div>
      )}
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.done && <p className="text-sm text-green-700">{state.done}</p>}

      <button
        type="submit"
        disabled={pending || count === 0 || !council}
        className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {pending ? "Issuing…" : `Issue ${count} eligibility letter${count === 1 ? "" : "s"}`}
      </button>
    </form>
  );
}

function RevokeButton({ letterId }: { letterId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="block text-xs text-red-600 hover:underline">
        Revoke
      </button>
    );
  }
  return (
    <div className="space-y-1">
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Why? The student and the council are told."
        aria-label="Reason for revoking"
        className="block w-full rounded-md border border-gray-300 px-2 py-1 text-xs"
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => setError((await revokeEligibilityLetter(letterId, reason)).error ?? null))}
          className="rounded bg-red-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
        >
          {pending ? "Revoking…" : "Revoke letter"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-gray-500 hover:underline">
          Cancel
        </button>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
