"use client";

import { useActionState, useState, useTransition } from "react";
import { deleteDraft, emailInvoice, issueInvoice, recordPayment, removePayment, voidInvoice } from "../../billing/actions";

function Message({ result }: { result: { error?: string; ok?: string } | null | undefined }) {
  if (!result) return null;
  if (result.error) return <p className="text-sm text-red-600">{result.error}</p>;
  if (result.ok) return <p className="text-sm text-green-700">{result.ok}</p>;
  return null;
}

export function DraftActions({ invoiceId, hasEmail }: { invoiceId: string; hasEmail: boolean }) {
  const [pending, start] = useTransition();
  const [sendByEmail, setSendByEmail] = useState(hasEmail);
  const [result, setResult] = useState<{ error?: string; ok?: string } | null>(null);
  return (
    <section className="space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-5">
      <h2 className="text-sm font-semibold text-gray-900">Issue this invoice</h2>
      <p className="text-sm text-gray-600">
        Issuing gives it its number and shows it to the school&apos;s administrators under Billing. Check the PDF first.
      </p>
      <label className={`flex items-center gap-2 text-sm ${hasEmail ? "text-gray-800" : "text-gray-400"}`}>
        <input type="checkbox" checked={sendByEmail} disabled={!hasEmail} onChange={(e) => setSendByEmail(e.target.checked)} className="h-4 w-4" />
        Email it to the billing address, with the PDF attached
        {!hasEmail && " (no billing email on this invoice)"}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => setResult(await issueInvoice(invoiceId, sendByEmail)))}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {pending ? "Issuing…" : "Issue invoice"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (!window.confirm("Delete this draft? Its students become billable again.")) return;
            start(async () => setResult(await deleteDraft(invoiceId)));
          }}
          className="text-sm font-medium text-red-600 hover:underline disabled:opacity-60"
        >
          Delete draft
        </button>
      </div>
      <Message result={result} />
    </section>
  );
}

export function IssuedActions({ invoiceId, hasEmail, canVoid }: { invoiceId: string; hasEmail: boolean; canVoid: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ error?: string; ok?: string } | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-3">
        {hasEmail && (
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => setResult(await emailInvoice(invoiceId)))}
            className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            {pending ? "Sending…" : "Email invoice again"}
          </button>
        )}
        {canVoid && !voiding && (
          <button type="button" onClick={() => setVoiding(true)} className="text-sm font-medium text-red-600 hover:underline">
            Void invoice
          </button>
        )}
      </div>
      {voiding && (
        <div className="space-y-2 rounded-md bg-red-50 p-3">
          <label htmlFor="voidReason" className="block text-sm font-medium text-red-800">
            Why is it being voided?
          </label>
          <input id="voidReason" value={reason} onChange={(e) => setReason(e.target.value)} className="block w-full rounded-md border border-red-200 px-3 py-2" />
          <p className="text-xs text-red-700">The number is kept; its students can go on a new invoice.</p>
          <div className="flex gap-3">
            <button
              type="button"
              disabled={pending || !reason.trim()}
              onClick={() => start(async () => setResult(await voidInvoice(invoiceId, reason)))}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
            >
              Void invoice
            </button>
            <button type="button" onClick={() => setVoiding(false)} className="text-sm text-gray-600 hover:underline">
              Cancel
            </button>
          </div>
        </div>
      )}
      <Message result={result} />
    </section>
  );
}

export function PaymentForm({
  invoiceId,
  currency,
  defaultAmount,
  today,
  methods,
}: {
  invoiceId: string;
  currency: string;
  defaultAmount: string;
  today: string;
  methods: string[];
}) {
  const [state, action, pending] = useActionState(recordPayment.bind(null, invoiceId), undefined);
  return (
    <details className="rounded-md bg-gray-50">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-blue-600">+ Record a payment</summary>
      <form key={state?.ok ?? "payment"} action={action} className="grid gap-3 p-3 sm:grid-cols-2">
        <div>
          <label htmlFor="amount" className="block text-sm font-medium text-gray-700">Amount ({currency})</label>
          <input id="amount" name="amount" inputMode="decimal" required defaultValue={defaultAmount} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
        </div>
        <div>
          <label htmlFor="paidOn" className="block text-sm font-medium text-gray-700">Received on</label>
          <input id="paidOn" name="paidOn" type="date" required defaultValue={today} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
        </div>
        <div>
          <label htmlFor="method" className="block text-sm font-medium text-gray-700">Method</label>
          <select id="method" name="method" defaultValue={methods[0]} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2">
            {methods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="reference" className="block text-sm font-medium text-gray-700">Reference (optional)</label>
          <input id="reference" name="reference" className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
        </div>
        <div className="sm:col-span-2">
          {state?.error && <p className="mb-2 text-sm text-red-600">{state.error}</p>}
          {state?.ok && <p className="mb-2 text-sm text-green-700">{state.ok}</p>}
          <button type="submit" disabled={pending} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
            {pending ? "Saving…" : "Record payment"}
          </button>
        </div>
      </form>
    </details>
  );
}

export function RemovePaymentButton({ paymentId }: { paymentId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Remove this payment? Use this only for a payment entered by mistake.")) return;
          start(async () => setError((await removePayment(paymentId)).error ?? null));
        }}
        className="text-xs text-red-600 hover:underline disabled:opacity-60"
      >
        Remove
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
