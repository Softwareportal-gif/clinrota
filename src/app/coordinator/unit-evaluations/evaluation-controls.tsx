"use client";

import { useState, useTransition } from "react";
import { markUnitEvaluationChecked, voidUnitEvaluation, type CoordinatorUnitEvalResult } from "./actions";

export function EvaluationControls({ id, hasOpenFlags }: { id: string; hasOpenFlags: boolean }) {
  const [result, setResult] = useState<CoordinatorUnitEvalResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (action: () => Promise<CoordinatorUnitEvalResult>) =>
    startTransition(async () => setResult(await action()));

  return (
    <div className="flex flex-wrap items-center gap-2">
      {hasOpenFlags && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => run(() => markUnitEvaluationChecked(id))}
          className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 disabled:opacity-60"
        >
          Checked — keep it
        </button>
      )}
      <button
        type="button"
        disabled={isPending}
        onClick={() => {
          const reason = prompt("Why are you voiding this evaluation? Its case approvals will be undone.");
          if (reason !== null) run(() => voidUnitEvaluation(id, reason));
        }}
        className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 disabled:opacity-60"
      >
        Void
      </button>
      {result?.success && <span className="text-xs text-green-700">{result.success}</span>}
      {result?.error && <span className="text-xs text-red-700">{result.error}</span>}
    </div>
  );
}
