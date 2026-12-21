"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CriteriaPreview } from "@/components/criteria-preview";
import { applyCriteria, readCriteria, switchCriteria, type ReadState } from "./actions";

const button = "rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50";
const secondary = "rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50";

export function UploadCriteriaForm() {
  const router = useRouter();
  const [state, read, reading] = useActionState(readCriteria, {} as ReadState);
  const [mode, setMode] = useState<"file" | "text">("file");
  const [text, setText] = useState("");
  const [dismissed, setDismissed] = useState<ReadState | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const [applying, startApply] = useTransition();

  const draft = state !== dismissed ? state.draft : undefined;

  if (applied) {
    return (
      <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
        Your criteria are now in use. Supervisors will grade on them from the next evaluation they start.
      </p>
    );
  }

  if (draft) {
    return (
      <div className="space-y-4">
        <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">
          Check these were read correctly from <strong>{state.fileName}</strong>. Nothing changes until you choose Use these criteria.
        </div>
        <p className="text-base font-semibold text-gray-900">{draft.title}</p>
        <CriteriaPreview rubric={draft.rubric} />
        {applyError && <p className="text-sm text-red-600">{applyError}</p>}
        <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-4">
          <button
            type="button"
            disabled={applying}
            className={button}
            onClick={() =>
              startApply(async () => {
                setApplyError(null);
                const result = await applyCriteria(draft, state.fileName ?? "");
                if (result.error) setApplyError(result.error);
                else {
                  setApplied(true);
                  router.refresh();
                }
              })
            }
          >
            {applying ? "Saving..." : "Use these criteria"}
          </button>
          <button type="button" disabled={applying} className={secondary} onClick={() => setDismissed(state)}>
            Discard
          </button>
        </div>
      </div>
    );
  }

  return (
    <form action={read} className="space-y-4">
      <div className="flex gap-1 rounded-md bg-gray-100 p-1 text-sm w-fit">
        {(["file", "text"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`rounded px-3 py-1 ${mode === m ? "bg-white font-medium text-gray-900 shadow-sm" : "text-gray-600"}`}
          >
            {m === "file" ? "Upload a PDF" : "Paste text"}
          </button>
        ))}
      </div>

      {mode === "file" ? (
        <label className="block text-sm font-medium text-gray-700">
          Assessment form (PDF, up to 4 MB)
          <input
            type="file"
            name="file"
            accept="application/pdf,.pdf"
            required
            className="mt-1 block w-full text-sm text-gray-700 file:mr-3 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-gray-700 hover:file:bg-gray-200"
          />
        </label>
      ) : (
        <label className="block text-sm font-medium text-gray-700">
          Criteria
          <textarea
            name="text"
            required
            rows={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={"Rating scale: 1 Unsatisfactory, 2 Needs improvement, 3 Satisfactory, 4 Excellent\n\nProfessional conduct\n- Punctuality and attendance\n- Communication with patients\n..."}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-normal"
          />
        </label>
      )}

      {state.error && state !== dismissed && <p className="text-sm text-red-600">{state.error}</p>}
      <button type="submit" disabled={reading} className={button}>
        {reading ? "Reading the criteria..." : "Read criteria"}
      </button>
      {reading && <p className="text-xs text-gray-500">This usually takes 10 to 30 seconds.</p>}
    </form>
  );
}

export function SwitchCriteriaForm({
  currentId,
  options,
}: {
  currentId: string;
  options: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState(switchCriteria, {} as { error?: string; done?: boolean });
  const [choice, setChoice] = useState(currentId);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="block min-w-0 flex-1 text-sm font-medium text-gray-700">
        Criteria
        <select
          name="templateId"
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-normal"
        >
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pending || choice === currentId} className={secondary}>
        {pending ? "Switching..." : "Switch"}
      </button>
      {state.error && <p className="w-full text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
