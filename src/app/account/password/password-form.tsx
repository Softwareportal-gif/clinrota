"use client";

import { useActionState } from "react";
import { changePassword } from "./actions";

const field = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm";

export function ChangePasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, action, pending] = useActionState(changePassword, undefined);
  if (state?.done) {
    return <p className="rounded-md bg-green-50 px-3 py-2 text-sm font-medium text-green-800">Your password is changed. Use the new one next time you sign in.</p>;
  }
  return (
    <form action={action} className="space-y-4">
      {hasPassword && (
        <label className="block text-sm font-medium text-gray-700">
          Current password
          <input name="current" type="password" required autoComplete="current-password" className={field} />
        </label>
      )}
      <label className="block text-sm font-medium text-gray-700">
        New password
        <input name="password" type="password" required minLength={8} autoComplete="new-password" className={field} />
      </label>
      <label className="block text-sm font-medium text-gray-700">
        New password again
        <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className={field} />
      </label>
      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-lg bg-[#17153B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2A2760] disabled:opacity-60">
        {pending ? "Saving..." : "Change password"}
      </button>
    </form>
  );
}
