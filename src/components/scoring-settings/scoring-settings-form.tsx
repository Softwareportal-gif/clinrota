"use client";

import { useActionState, useState } from "react";
import { saveScoringConfig } from "./actions";
import { SCORE_PARTS, type ScorePartKey } from "@/lib/score-parts";

export function ScoringSettingsForm({
  initialPercents,
  initialPassThreshold,
}: {
  initialPercents: Record<ScorePartKey, number>;
  initialPassThreshold: number;
}) {
  const [state, formAction, isPending] = useActionState(saveScoringConfig, undefined);
  const [percents, setPercents] = useState(initialPercents);
  const total = SCORE_PARTS.reduce((sum, p) => sum + (Number.isFinite(percents[p.key]) ? percents[p.key] : 0), 0);
  const balanced = Math.abs(total - 100) < 0.001;

  return (
    <form action={formAction} className="space-y-6 rounded-xl border border-gray-200 bg-white p-6">
      <div>
        <h2 className="text-base font-semibold text-gray-900">What makes up the clinical score</h2>
        <p className="mt-1 text-sm text-gray-600">
          Give each part a share of 100%. Use 0 for a part you don&apos;t count. As results come in during a placement, each
          part adds its points, so every student&apos;s score builds up towards 100.
        </p>
      </div>

      <div className="divide-y divide-gray-100 border-y border-gray-100">
        {SCORE_PARTS.map((part) => (
          <div key={part.key} className="flex items-center justify-between gap-4 py-3">
            <label htmlFor={part.field} className="min-w-0">
              <span className="block text-sm font-medium text-gray-900">{part.label}</span>
              <span className="block text-xs text-gray-500">{part.help}</span>
            </label>
            <div className="flex shrink-0 items-center gap-1.5">
              <input
                id={part.field}
                name={part.field}
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="any"
                value={Number.isFinite(percents[part.key]) ? percents[part.key] : ""}
                onChange={(e) => setPercents((prev) => ({ ...prev, [part.key]: e.target.value === "" ? NaN : Number(e.target.value) }))}
                className="w-20 rounded-md border border-gray-300 px-3 py-2 text-right text-base"
              />
              <span className="text-sm text-gray-500">%</span>
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between py-3">
          <span className="text-sm font-semibold text-gray-900">Total</span>
          <span className={`text-sm font-semibold ${balanced ? "text-green-700" : "text-red-600"}`} aria-live="polite">
            {Math.round(total * 100) / 100}% {balanced ? "" : "(must be 100%)"}
          </span>
        </div>
      </div>

      <div>
        <label htmlFor="passThreshold" className="block text-sm font-medium text-gray-900">
          Pass mark (%)
        </label>
        <p className="text-xs text-gray-500">The final score a student needs to pass the placement.</p>
        <input
          id="passThreshold"
          name="passThreshold"
          type="number"
          inputMode="decimal"
          min={0}
          max={100}
          step="any"
          defaultValue={initialPassThreshold}
          required
          className="mt-2 block w-28 rounded-md border border-gray-300 px-3 py-2 text-base"
        />
      </div>

      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.success && <p className="text-sm text-green-700">Saved. Every student&apos;s score now uses these percentages.</p>}

      <button
        type="submit"
        disabled={isPending || !balanced}
        className="rounded-md bg-blue-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60"
      >
        {isPending ? "Saving..." : "Save"}
      </button>
    </form>
  );
}
