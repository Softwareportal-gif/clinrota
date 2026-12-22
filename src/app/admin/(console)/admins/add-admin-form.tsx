"use client";

import { useActionState } from "react";
import { addAdmin } from "./actions";

const field = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm";

export function AddAdminForm() {
  const [state, action, pending] = useActionState(addAdmin, undefined);
  return (
    <form action={action} className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-900">Add an administrator</h2>
      <p className="text-sm text-gray-600">They get full access, the same as you. Only add someone you fully trust.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm font-medium text-gray-700">
          Full name
          <input name="name" required className={field} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Email
          <input name="email" type="email" required className={field} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Temporary password
          <input name="password" type="text" required minLength={8} autoComplete="off" className={field} />
        </label>
      </div>
      {state && !state.ok && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <button type="submit" disabled={pending} className="rounded-md bg-[#17153B] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Adding..." : "Add administrator"}
      </button>
    </form>
  );
}
