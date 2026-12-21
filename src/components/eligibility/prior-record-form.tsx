"use client";

import { startTransition, useActionState } from "react";
import { savePriorRecord, type PriorState } from "./record-actions";

const field = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm";

export function PriorRecordForm({
  studentId,
  values,
}: {
  studentId: string;
  values: { placements: number; hours: number; cases: number; note: string | null };
}) {
  const [state, action, pending] = useActionState<PriorState, FormData>(savePriorRecord, undefined);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-3"
    >
      <input type="hidden" name="studentId" value={studentId} />
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm text-gray-700">
          Placements completed
          <input name="priorPlacements" type="number" min={0} step={1} defaultValue={values.placements || ""} className={field} />
        </label>
        <label className="text-sm text-gray-700">
          Clinical hours
          <input name="priorHours" type="number" min={0} step="0.5" defaultValue={values.hours || ""} className={field} />
        </label>
        <label className="text-sm text-gray-700">
          Cases logged
          <input name="priorCases" type="number" min={0} step={1} defaultValue={values.cases || ""} className={field} />
        </label>
      </div>
      <label className="block text-sm text-gray-700">
        Source of the record
        <input name="priorNote" maxLength={300} defaultValue={values.note ?? ""} placeholder="Paper logbook, Levels 100–200 (2024–2026)" className={field} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
          {pending ? "Saving…" : "Save earlier training"}
        </button>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.done && <p className="text-sm text-green-700">{state.done}</p>}
      </div>
    </form>
  );
}
