"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { parseDraft, UNIT_EVALUATION_ITEMS, UNIT_EVALUATION_SCALE, type UnitEvaluationDraft } from "@/lib/unit-evaluation";
import { saveUnitEvaluationDraft, submitUnitEvaluation } from "./actions";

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

// How long after the last change the answers are saved to Praxxt. A copy is
// also kept on the device straight away, for when the network drops.
const SAVE_DELAY_MS = 800;

type SaveStatus = "idle" | "saving" | "saved" | "offline";

function savedTime(iso: string | null): string {
  return iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
}

// Every field is controlled: React resets uncontrolled fields after a form
// action, which would wipe a busy in-charge's answers on any server error.
export function UnitEvaluationForm({
  token,
  studentName,
  unitName,
  defaultName,
  requestId,
  savedDraft,
  savedAt,
  entries,
}: {
  token: string;
  studentName: string;
  unitName: string;
  defaultName: string;
  requestId: string;
  savedDraft: UnitEvaluationDraft | null;
  savedAt: string | null;
  entries: Entry[];
}) {
  const [state, formAction, isPending] = useActionState(submitUnitEvaluation.bind(null, token), undefined);
  const [decisions, setDecisions] = useState<Record<string, "approve" | "revise">>(savedDraft?.decisions ?? {});
  const [entryComments, setEntryComments] = useState<Record<string, string>>(savedDraft?.entryComments ?? {});
  const [ratings, setRatings] = useState<Record<string, number>>(savedDraft?.ratings ?? {});
  const [fullName, setFullName] = useState(savedDraft?.fullName || defaultName);
  const [rank, setRank] = useState(savedDraft?.rank ?? "");
  const [pin, setPin] = useState(savedDraft?.pin ?? "");
  const [comments, setComments] = useState(savedDraft?.comments ?? "");
  const [lastField, setLastField] = useState(savedDraft?.lastField ?? "");
  const [attest, setAttest] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(savedAt ? "saved" : "idle");
  const [lastSaved, setLastSaved] = useState<string | null>(savedAt);
  const [resumed, setResumed] = useState(savedAt !== null);

  const storageKey = `praxxt:unit-evaluation:${requestId}`;
  const draft: UnitEvaluationDraft = { decisions, entryComments, ratings, fullName, rank, pin, comments, lastField };
  const draftJson = JSON.stringify(draft);
  const latestDraft = useRef(draftJson);
  const savedJson = useRef(draftJson); // what Praxxt last stored
  const unsaved = useRef(false);

  // On opening: a copy kept on this device can be newer than Praxxt's (the
  // page was closed, or the network dropped, before it saved). Then go back
  // to the question they were on.
  useEffect(() => {
    let local: { savedAt?: number; draft?: unknown } | null = null;
    try {
      local = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    } catch {
      local = null;
    }
    const serverTime = savedAt ? Date.parse(savedAt) : 0;
    const newer = local && typeof local.savedAt === "number" && local.savedAt > serverTime ? parseDraft(local.draft) : null;
    const current = newer ?? savedDraft;
    if (newer) {
      // Syncing from the device's storage, which React can't read on the server.
      /* eslint-disable react-hooks/set-state-in-effect */
      setDecisions(newer.decisions);
      setEntryComments(newer.entryComments);
      setRatings(newer.ratings);
      setFullName(newer.fullName || defaultName);
      setRank(newer.rank);
      setPin(newer.pin);
      setComments(newer.comments);
      setLastField(newer.lastField);
      setResumed(true);
      unsaved.current = true;
      /* eslint-enable react-hooks/set-state-in-effect */
    }
    if (current?.lastField) {
      const field = document.querySelector(`[name="${CSS.escape(current.lastField)}"]`);
      field?.scrollIntoView({ block: "center" });
    }
    // Runs once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Every change: keep a copy on the device now, and save to Praxxt shortly after.
  useEffect(() => {
    latestDraft.current = draftJson;
    if (draftJson === savedJson.current) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ savedAt: Date.now(), draft: JSON.parse(draftJson) }));
    } catch {
      // Private browsing or a full device: Praxxt's copy still saves.
    }
    unsaved.current = true;
    const timer = setTimeout(async () => {
      setSaveStatus("saving");
      try {
        const result = await saveUnitEvaluationDraft(token, JSON.parse(draftJson));
        if (result.ok) {
          savedJson.current = draftJson;
          unsaved.current = latestDraft.current !== draftJson;
          setLastSaved(result.savedAt);
          setSaveStatus("saved");
        } else {
          setSaveStatus(result.error === "closed" ? "idle" : "offline");
        }
      } catch {
        setSaveStatus("offline");
      }
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
    // draftJson captures every field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftJson]);

  // Leaving the page (locking the phone, switching apps), or the network
  // coming back after a drop: save whatever isn't saved yet, straight away.
  useEffect(() => {
    const flush = () => {
      if (!unsaved.current) return;
      const json = latestDraft.current;
      saveUnitEvaluationDraft(token, JSON.parse(json))
        .then((result) => {
          if (!result.ok) return;
          savedJson.current = json;
          unsaved.current = latestDraft.current !== json;
          setLastSaved(result.savedAt);
          setSaveStatus("saved");
        })
        .catch(() => {});
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", flush);
    };
  }, [token]);

  const trackField = (e: React.FocusEvent<HTMLFormElement>) => {
    const name = (e.target as HTMLElement).getAttribute("name");
    if (name && name !== "attest" && name !== lastField) setLastField(name);
  };

  const approveAll = () => setDecisions(Object.fromEntries(entries.map((e) => [e.id, "approve" as const])));

  return (
    <form
      action={formAction}
      onFocus={trackField}
      onSubmit={() => {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // Nothing kept on the device.
        }
      }}
      className="space-y-6"
    >
      {resumed && (
        <p role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          Welcome back. We kept your answers from last time, so carry on where you stopped.
        </p>
      )}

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
              placeholder="e.g. Ward In-charge, Senior Medical Officer, Senior Physiotherapist"
              value={rank}
              onChange={(e) => setRank(e.target.value)}
              className={input}
            />
          </label>
          <label className="block text-sm font-medium text-[#17153B]">
            Professional licence number
            <input
              name="pin"
              placeholder="e.g. NMC PIN, AHPC, MDC or Pharmacy Council number"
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

      <p className="text-center text-xs text-[#5E5C7A]" aria-live="polite" suppressHydrationWarning>
        {saveStatus === "saving" && "Saving…"}
        {saveStatus === "saved" && `Saved${lastSaved ? ` at ${savedTime(lastSaved)}` : ""}. You can close this page and come back to this link later.`}
        {saveStatus === "offline" && "Saved on this phone only. It will save to Praxxt when you're back online."}
        {saveStatus === "idle" && "Your answers save as you go."}
      </p>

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
