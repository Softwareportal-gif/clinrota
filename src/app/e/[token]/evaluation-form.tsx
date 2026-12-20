"use client";

import { useActionState, useState } from "react";
import { UNIT_EVALUATION_ITEMS, UNIT_EVALUATION_SCALE } from "@/lib/unit-evaluation";
import { submitUnitEvaluation } from "./actions";

type Entry = {
  id: string;
  caseTitle: string;
  occurredAt: string;
  subjective: string;
  objectiveFindings: string;
  assessment: string;
  plan: string;
};

const card = "rounded-2xl border border-[#ECEBF5] bg-white p-6";
const input = "mt-1 block w-full rounded-lg border border-[#ECEBF5] px-3 py-2 text-base sm:text-sm";

// Every field is controlled: React resets uncontrolled fields after a form
// action, which would wipe a busy in-charge's answers on any server error.
export function UnitEvaluationForm({
  token,
  studentName,
  unitName,
  defaultName,
  entries,
}: {
  token: string;
  studentName: string;
  unitName: string;
  defaultName: string;
  entries: Entry[];
}) {
  const [state, formAction, isPending] = useActionState(submitUnitEvaluation.bind(null, token), undefined);
  const [decisions, setDecisions] = useState<Record<string, "approve" | "revise">>({});
  const [entryComments, setEntryComments] = useState<Record<string, string>>({});
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [fullName, setFullName] = useState(defaultName);
  const [rank, setRank] = useState("");
  const [pin, setPin] = useState("");
  const [comments, setComments] = useState("");
  const [attest, setAttest] = useState(false);

  const approveAll = () => setDecisions(Object.fromEntries(entries.map((e) => [e.id, "approve" as const])));

  return (
    <form action={formAction} className="space-y-6">
      {entries.map((e) => (
        <input key={e.id} type="hidden" name="entryIds" value={e.id} />
      ))}

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#17153B]">1. Cases logged on {unitName}</h2>
          {entries.length > 1 && (
            <button type="button" onClick={approveAll} className="text-sm font-semibold text-[#5A3BF0]">
              Approve all
            </button>
          )}
        </div>
        {entries.length === 0 ? (
          <p className="mt-2 text-sm text-[#5E5C7A]">No cases are waiting for approval. Go straight to the evaluation below.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {entries.map((e) => (
              <li key={e.id} className="rounded-xl border border-[#ECEBF5] p-4">
                <p className="text-sm font-semibold text-[#17153B]">{e.caseTitle}</p>
                <p className="text-xs text-[#5E5C7A]">{e.occurredAt}</p>
                <details className="mt-2 text-sm text-[#17153B]">
                  <summary className="cursor-pointer text-xs font-semibold text-[#5A3BF0]">Read the case</summary>
                  <dl className="mt-2 space-y-2">
                    {(
                      [
                        ["Subjective", e.subjective],
                        ["Objective", e.objectiveFindings],
                        ["Assessment", e.assessment],
                        ["Plan", e.plan],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-xs font-semibold text-[#5E5C7A]">{label}</dt>
                        <dd className="whitespace-pre-wrap">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(
                    [
                      ["approve", "Approve"],
                      ["revise", "Return for correction"],
                    ] as const
                  ).map(([value, label]) => (
                    <label key={value} className="cursor-pointer">
                      <input
                        type="radio"
                        name={`decision_${e.id}`}
                        value={value}
                        required
                        checked={decisions[e.id] === value}
                        onChange={() => setDecisions((d) => ({ ...d, [e.id]: value }))}
                        className="peer sr-only"
                      />
                      <span className="inline-block rounded-lg border border-[#ECEBF5] px-3 py-1.5 text-sm font-medium text-[#17153B] peer-checked:border-[#5A3BF0] peer-checked:bg-[#5A3BF0] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#5A3BF0]">
                        {label}
                      </span>
                    </label>
                  ))}
                </div>
                {decisions[e.id] === "revise" && (
                  <textarea
                    name={`comment_${e.id}`}
                    required
                    rows={2}
                    maxLength={2000}
                    placeholder="What should the student correct?"
                    value={entryComments[e.id] ?? ""}
                    onChange={(ev) => setEntryComments((c) => ({ ...c, [e.id]: ev.target.value }))}
                    className={input}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="text-base font-bold text-[#17153B]">2. Rate {studentName}</h2>
        <p className="mt-1 text-xs text-[#5E5C7A]">
          {UNIT_EVALUATION_SCALE.map((s) => `${s.value} = ${s.label}`).join(" · ")}
        </p>
        <div className="mt-4 space-y-4">
          {UNIT_EVALUATION_ITEMS.map((item) => (
            <fieldset key={item.key}>
              <legend className="text-sm font-medium text-[#17153B]">{item.label}</legend>
              <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                {UNIT_EVALUATION_SCALE.map((s) => (
                  <label key={s.value} className="cursor-pointer" title={s.label}>
                    <input
                      type="radio"
                      name={`rating_${item.key}`}
                      value={s.value}
                      required
                      checked={ratings[item.key] === s.value}
                      onChange={() => setRatings((r) => ({ ...r, [item.key]: s.value }))}
                      className="peer sr-only"
                      aria-label={`${s.value}, ${s.label}`}
                    />
                    <span className="block rounded-lg border border-[#ECEBF5] py-2 text-center text-sm font-semibold text-[#17153B] peer-checked:border-[#5A3BF0] peer-checked:bg-[#5A3BF0] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#5A3BF0]">
                      {s.value}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <label className="mt-5 block text-sm font-medium text-[#17153B]">
          Comments (optional)
          <textarea
            name="comments"
            rows={3}
            maxLength={4000}
            placeholder="Strengths, and what to work on"
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            className={input}
          />
        </label>
      </section>

      <section className={card}>
        <h2 className="text-base font-bold text-[#17153B]">3. Your details</h2>
        <div className="mt-4 space-y-4">
          <label className="block text-sm font-medium text-[#17153B]">
            Full name
            <input name="fullName" required maxLength={100} value={fullName} onChange={(e) => setFullName(e.target.value)} className={input} />
          </label>
          <label className="block text-sm font-medium text-[#17153B]">
            Rank or position
            <input
              name="rank"
              required
              maxLength={100}
              placeholder="e.g. Senior Nursing Officer, Ward In-charge"
              value={rank}
              onChange={(e) => setRank(e.target.value)}
              className={input}
            />
          </label>
          <label className="block text-sm font-medium text-[#17153B]">
            NMC PIN
            <input
              name="pin"
              required
              maxLength={30}
              autoComplete="off"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className={input}
            />
          </label>
          <label className="flex items-start gap-2 text-sm text-[#17153B]">
            <input type="checkbox" name="attest" required checked={attest} onChange={(e) => setAttest(e.target.checked)} className="mt-1" />
            <span>
              I confirm that I supervised {studentName} on {unitName} during this period, and that this evaluation is my own.
            </span>
          </label>
        </div>
      </section>

      {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-lg bg-[#5A3BF0] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {isPending ? "Submitting…" : "Submit evaluation"}
      </button>
    </form>
  );
}
