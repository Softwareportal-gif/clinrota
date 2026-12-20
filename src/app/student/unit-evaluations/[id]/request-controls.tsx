"use client";

import { useActionState, useState, useTransition } from "react";
import { cancelUnitEvaluation, resendUnitEvaluation, updateUnitEvaluator, type UnitEvalActionResult } from "../actions";
import { ACCENT, BORDER, INK, TEXT_SECONDARY } from "../../dashboard-sections/colors";

export function ShareLink({ url, whatsappHref }: { url: string; whatsappHref: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <p className="break-all rounded-lg bg-gray-50 px-3 py-2 text-xs" style={{ color: TEXT_SECONDARY }}>{url}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={copy}
          className="rounded-lg border px-4 py-2 text-sm font-semibold"
          style={{ borderColor: BORDER, color: INK }}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
          style={{ background: "#1FA855" }}
        >
          Share on WhatsApp
        </a>
      </div>
    </div>
  );
}

export function RequestActions({
  requestId,
  evaluatorName,
  evaluatorEmail,
}: {
  requestId: string;
  evaluatorName: string;
  evaluatorEmail: string;
}) {
  const [result, setResult] = useState<UnitEvalActionResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(evaluatorName);
  const [email, setEmail] = useState(evaluatorEmail);
  const [editState, editAction, isSaving] = useActionState(updateUnitEvaluator.bind(null, requestId), undefined);

  const run = (action: () => Promise<UnitEvalActionResult>) =>
    startTransition(async () => setResult(await action()));

  return (
    <section className="space-y-4 rounded-2xl bg-white p-6" style={{ border: `1px solid ${BORDER}` }}>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => run(() => resendUnitEvaluation(requestId))}
          className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          style={{ background: ACCENT }}
        >
          Resend email
        </button>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="rounded-lg border px-4 py-2 text-sm font-semibold"
          style={{ borderColor: BORDER, color: INK }}
        >
          Change evaluator
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            if (confirm("Withdraw this request? The link will stop working.")) run(() => cancelUnitEvaluation(requestId));
          }}
          className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-60"
        >
          Withdraw
        </button>
      </div>

      {result?.success && <p className="text-sm text-green-700">{result.success}</p>}
      {result?.error && <p role="alert" className="text-sm text-red-700">{result.error}</p>}

      {editing && (
        <form action={editAction} className="space-y-3 border-t pt-4" style={{ borderColor: BORDER }}>
          <p className="text-xs" style={{ color: TEXT_SECONDARY }}>
            The link already sent stops working, and a new one goes to the address below.
          </p>
          <input
            name="evaluatorName"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="In-charge's name"
            className="block w-full rounded-lg border px-3 py-2 text-base sm:text-sm"
            style={{ borderColor: BORDER }}
          />
          <input
            name="evaluatorEmail"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="In-charge's email"
            className="block w-full rounded-lg border px-3 py-2 text-base sm:text-sm"
            style={{ borderColor: BORDER }}
          />
          {editState?.error && <p role="alert" className="text-sm text-red-700">{editState.error}</p>}
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: ACCENT }}
          >
            {isSaving ? "Sending…" : "Save and send"}
          </button>
        </form>
      )}
    </section>
  );
}
