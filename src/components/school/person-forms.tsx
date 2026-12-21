"use client";

import { useActionState, useState, useTransition } from "react";
import { addAcademicCoordinator, addCoordinator, addSchoolAdmin, resendInvitation, setIssuesEligibility, type InviteState } from "./actions";

const inputClass = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-base";

function PersonForm({
  id,
  summary,
  submitLabel,
  action,
}: {
  id: string;
  summary: string;
  submitLabel: string;
  action: (prev: InviteState, formData: FormData) => Promise<InviteState>;
}) {
  const [state, formAction, isPending] = useActionState(action, undefined);
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-sm font-medium text-blue-600">{summary}</summary>
      {/* Remounting on each success (key) clears the fields for the next one. */}
      <form key={state?.ok ? state.message : "form"} action={formAction} className="mt-3 space-y-3 rounded-md bg-gray-50 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`name-${id}`} className="block text-sm font-medium text-gray-700">
              Full name
            </label>
            <input id={`name-${id}`} name="name" type="text" required className={inputClass} />
          </div>
          <div>
            <label htmlFor={`email-${id}`} className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input id={`email-${id}`} name="email" type="email" required className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor={`password-${id}`} className="block text-sm font-medium text-gray-700">
            Temporary password (optional)
          </label>
          <input id={`password-${id}`} name="password" type="password" minLength={8} autoComplete="new-password" className={inputClass} />
          <p className="mt-1 text-xs text-gray-500">
            They&apos;re emailed an invitation to sign in with an emailed link. Set a password too if email isn&apos;t
            working yet, and share it with them yourself.
          </p>
        </div>
        {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
        <button type="submit" disabled={isPending} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {isPending ? "Adding…" : submitLabel}
        </button>
      </form>
    </details>
  );
}

export function AddCoordinatorForm({ programId }: { programId: string }) {
  return (
    <PersonForm id={`coord-${programId}`} summary="+ Add clinical coordinator" submitLabel="Add coordinator" action={addCoordinator.bind(null, programId)} />
  );
}

export function AddAcademicCoordinatorForm({ programId }: { programId: string }) {
  return (
    <PersonForm
      id={`acad-${programId}`}
      summary="+ Add academic coordinator"
      submitLabel="Add academic coordinator"
      action={addAcademicCoordinator.bind(null, programId)}
    />
  );
}

export function IssuesEligibilityToggle({ coordinatorProfileId, allowed }: { coordinatorProfileId: string; allowed: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600">
      <input
        type="checkbox"
        checked={allowed}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.checked;
          start(async () => setError((await setIssuesEligibility(coordinatorProfileId, next)).error ?? null));
        }}
      />
      Also issues eligibility letters
      {error && <span className="text-red-600">{error}</span>}
    </label>
  );
}

export function AddSchoolAdminForm({ institutionId }: { institutionId: string | null }) {
  return (
    <PersonForm id={`admin-${institutionId ?? "own"}`} summary="+ Add administrator" submitLabel="Add administrator" action={addSchoolAdmin.bind(null, institutionId)} />
  );
}

export function ResendInvitationButton({ userId }: { userId: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await resendInvitation(userId);
            setMessage({ ok: r.ok, text: r.message });
          })
        }
        className="text-xs font-medium text-blue-600 hover:underline disabled:opacity-60"
      >
        {pending ? "Sending…" : "Resend invitation"}
      </button>
      {message && <span className={`text-xs ${message.ok ? "text-green-700" : "text-red-600"}`}>{message.text}</span>}
    </span>
  );
}
