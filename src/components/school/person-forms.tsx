"use client";

import { useActionState, useState, useTransition } from "react";
import {
  addAcademicCoordinator,
  addCoordinator,
  addSchoolAdmin,
  reactivateCoordinator,
  removeFromProgramme,
  resendInvitation,
  setIssuesEligibility,
  setProgrammeCouncil,
  setProgrammeTotals,
  type InviteState,
} from "./actions";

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
            working yet, and share it with them yourself. Someone who already coordinates another programme here keeps
            one account: enter their usual email.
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

// Remove from this programme (or deactivate, if it's their only one), or
// let a deactivated coordinator back in.
export function CoordinatorAccessButtons({
  coordinatorProfileId,
  programId,
  isActive,
  otherProgrammes,
  name,
}: {
  coordinatorProfileId: string;
  programId: string;
  isActive: boolean;
  otherProgrammes: number;
  name: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const label = !isActive ? "Reactivate" : otherProgrammes > 0 ? "Remove from programme" : "Deactivate";
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (isActive && !confirm(otherProgrammes > 0 ? `Remove ${name} from this programme? They keep their other programmes.` : `Deactivate ${name}? They will no longer be able to sign in.`)) return;
          start(async () => {
            const result = isActive ? await removeFromProgramme(coordinatorProfileId, programId) : await reactivateCoordinator(coordinatorProfileId, programId);
            setError(result.error ?? null);
          });
        }}
        className={`${isActive ? "text-red-600" : "text-green-700"} hover:underline disabled:opacity-50`}
      >
        {pending ? "Saving…" : label}
      </button>
      {error && <span className="text-red-600">{error}</span>}
    </span>
  );
}

export function ProgrammeCouncilSelect({
  programId,
  value,
  councils,
}: {
  programId: string;
  value: string | null;
  councils: { code: string; name: string }[];
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <label className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-600">
      Licensing council
      <select
        defaultValue={value ?? ""}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          start(async () => setError((await setProgrammeCouncil(programId, next)).error ?? null));
        }}
        className="rounded border border-gray-300 px-1.5 py-0.5 text-xs"
      >
        <option value="">Not set</option>
        {councils.map((c) => (
          <option key={c.code} value={c.code}>
            {c.name}
          </option>
        ))}
      </select>
      {error && <span className="text-red-600">{error}</span>}
    </label>
  );
}

// Programme-wide clinical totals for eligibility, on top of each
// placement's own minimums.
export function ProgrammeTotalsForm({ programId, hours, cases }: { programId: string; hours: number | null; cases: number | null }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ error?: string; done?: string } | null>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => setMsg(await setProgrammeTotals(programId, String(f.get("hours") ?? ""), String(f.get("cases") ?? ""))));
      }}
      className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-600"
    >
      For eligibility, at least
      <input name="hours" type="number" min={0} step="0.5" defaultValue={hours ?? ""} aria-label="Total clinical hours" className="w-20 rounded border border-gray-300 px-1.5 py-0.5 text-xs" />
      hours and
      <input name="cases" type="number" min={0} step={1} defaultValue={cases ?? ""} aria-label="Total cases" className="w-16 rounded border border-gray-300 px-1.5 py-0.5 text-xs" />
      cases in all
      <button type="submit" disabled={pending} className="font-medium text-blue-600 hover:underline disabled:opacity-50">
        {pending ? "Saving…" : "Save"}
      </button>
      {msg?.error && <span className="text-red-600">{msg.error}</span>}
      {msg?.done && <span className="text-green-700">{msg.done}</span>}
    </form>
  );
}
