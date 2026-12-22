"use client";

import { useActionState } from "react";
import { resetTwoStep } from "./actions";

// For staff: reset the two-step sign-in of someone who lost their phone.
export function ResetTwoStepForm({ who }: { who: string }) {
  const [state, action, pending] = useActionState(resetTwoStep, undefined);
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-900">Someone lost their phone?</h2>
      <p className="mt-1 text-sm text-gray-600">
        Reset the two-step sign-in of {who}. Next time they sign in, they set it up again on their new phone.
      </p>
      <form action={action} className="mt-3 flex flex-wrap gap-2">
        <input
          name="email"
          type="email"
          required
          placeholder="their.email@example.com"
          className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm"
        />
        <button type="submit" disabled={pending} className="rounded-md border border-gray-300 bg-white px-3.5 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60">
          {pending ? "Resetting..." : "Reset two-step sign-in"}
        </button>
      </form>
      {state?.error && <p role="alert" className="mt-2 text-sm text-red-600">{state.error}</p>}
      {state?.done && <p className="mt-2 text-sm text-green-700">{state.done}</p>}
    </section>
  );
}
