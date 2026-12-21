"use client";

import { useActionState, useState, useTransition } from "react";
import { closePreferenceCycle } from "./new/actions";
import { createPlacementBatch } from "../placements/actions";
import { toDateInputValue } from "@/lib/format-date";

export function CloseCycleButton({ cycleId }: { cycleId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm("Close choices now? Students who haven't submitted won't be able to.")) return;
          start(async () => setError((await closePreferenceCycle(cycleId)).error ?? null));
        }}
        className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
      >
        {pending ? "Closing…" : "Close choices now"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

// Hands out places from the students' submitted choices, as a bulk
// placement to check and post.
export function ProposeButton({
  cycleId,
  cohortId,
  start,
  end,
}: {
  cycleId: string;
  cohortId: string;
  start: Date;
  end: Date;
}) {
  const [state, action, pending] = useActionState(createPlacementBatch, undefined);
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="source" value="portal" />
      <input type="hidden" name="cohortId" value={cohortId} />
      <input type="hidden" name="preferenceCycleId" value={cycleId} />
      <input type="hidden" name="startDate" value={toDateInputValue(start)} />
      <input type="hidden" name="endDate" value={toDateInputValue(end)} />
      <button type="submit" disabled={pending} className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60">
        {pending ? "Proposing…" : "Propose placements"}
      </button>
      {state?.error && <span className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}
