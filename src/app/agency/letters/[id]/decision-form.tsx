"use client";

import { startTransition, useActionState } from "react";
import type { CouncilDecision } from "@/generated/prisma/client";
import { setCouncilDecision, type DecisionState } from "@/components/agency/actions";
import { COUNCIL_DECISIONS, COUNCIL_DECISION_LABEL } from "@/lib/council-decision";

export function DecisionForm({ letterId, decision, note }: { letterId: string; decision: CouncilDecision; note: string | null }) {
  const [state, action, pending] = useActionState<DecisionState, FormData>(setCouncilDecision, undefined);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-3"
    >
      <input type="hidden" name="letterId" value={letterId} />
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <legend className="sr-only">Decision</legend>
        {COUNCIL_DECISIONS.map((d) => (
          <label key={d} className="flex items-center gap-1.5">
            <input type="radio" name="decision" value={d} defaultChecked={d === decision} />
            {COUNCIL_DECISION_LABEL[d]}
          </label>
        ))}
      </fieldset>
      <label className="block text-sm text-gray-700">
        Note to the school (needed for a query or if not accepted)
        <textarea name="note" rows={2} maxLength={500} defaultValue={note ?? ""} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
          {pending ? "Saving…" : "Save decision"}
        </button>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.done && <p className="text-sm text-green-700">{state.done}</p>}
      </div>
    </form>
  );
}
