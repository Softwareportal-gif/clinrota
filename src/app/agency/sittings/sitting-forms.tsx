"use client";

import { useActionState, useTransition } from "react";
import { addSitting, setSittingOpen, type DecisionState } from "@/components/agency/actions";

export function AddSittingForm() {
  const [state, action, pending] = useActionState<DecisionState, FormData>(addSitting, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4">
      <label className="min-w-[16rem] flex-1 text-sm text-gray-700">
        New sitting
        <input name="name" required maxLength={160} placeholder="Licensure Examination, May 2027" className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
      </label>
      <button type="submit" disabled={pending} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
        {pending ? "Adding…" : "Open sitting"}
      </button>
      {state?.error && <p className="w-full text-sm text-red-600">{state.error}</p>}
      {state?.done && <p className="w-full text-sm text-green-700">{state.done}</p>}
    </form>
  );
}

export function SittingToggle({ sittingId, isOpen }: { sittingId: string; isOpen: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => setSittingOpen(sittingId, !isOpen))}
      className="text-sm font-medium text-blue-600 hover:underline disabled:opacity-50"
    >
      {pending ? "Saving…" : isOpen ? "Close" : "Reopen"}
    </button>
  );
}
