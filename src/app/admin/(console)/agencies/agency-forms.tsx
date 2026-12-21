"use client";

import { useActionState, useState, useTransition } from "react";
import { addAgencyUser, resendAgencyInvite, setAgencyUserActive, type AgencyFormState } from "./actions";

const field = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm";

export function AddAgencyUserForm({ councils }: { councils: { code: string; name: string }[] }) {
  const [state, action, pending] = useActionState<AgencyFormState, FormData>(addAgencyUser, undefined);
  return (
    <form key={state?.ok ? state.message : "form"} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="agency-body" className="block text-sm font-medium text-gray-700">Council</label>
          <select id="agency-body" name="regulatoryBody" className={field}>
            {councils.map((c) => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="agency-title" className="block text-sm font-medium text-gray-700">Job title (optional)</label>
          <input id="agency-title" name="jobTitle" placeholder="Deputy Registrar, Examinations" className={field} />
        </div>
        <div>
          <label htmlFor="agency-name" className="block text-sm font-medium text-gray-700">Full name</label>
          <input id="agency-name" name="name" required className={field} />
        </div>
        <div>
          <label htmlFor="agency-email" className="block text-sm font-medium text-gray-700">Work email</label>
          <input id="agency-email" name="email" type="email" required className={field} />
        </div>
      </div>
      <div>
        <label htmlFor="agency-password" className="block text-sm font-medium text-gray-700">Temporary password (optional)</label>
        <input id="agency-password" name="password" type="password" minLength={8} autoComplete="new-password" className={field} />
        <p className="mt-1 text-xs text-gray-500">
          They&apos;re emailed an invitation to sign in with an emailed link. Check who they are with the council before adding them: they
          will see every school&apos;s letters to the council.
        </p>
      </div>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <button type="submit" disabled={pending} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">
        {pending ? "Adding…" : "Add council account"}
      </button>
    </form>
  );
}

export function AgencyUserButtons({ userId, isActive, invited }: { userId: string; isActive: boolean; invited: boolean }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-3 text-xs">
      {isActive && invited && (
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => setNote((await resendAgencyInvite(userId)).message))}
          className="text-blue-600 hover:underline disabled:opacity-50"
        >
          Resend invitation
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setNote((await setAgencyUserActive(userId, !isActive)).error ?? null))}
        className={`${isActive ? "text-red-600" : "text-green-700"} hover:underline disabled:opacity-50`}
      >
        {isActive ? "Deactivate" : "Reactivate"}
      </button>
      {note && <span className="text-gray-600">{note}</span>}
    </span>
  );
}
