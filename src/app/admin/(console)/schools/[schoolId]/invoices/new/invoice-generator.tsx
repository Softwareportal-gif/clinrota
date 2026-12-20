"use client";

import { useActionState, useState } from "react";
import { computeTotals, formatMoney, MAX_TAX_LINES, parseMoney, type TaxInput } from "@/lib/billing";
import { createInvoice } from "../../../../billing/actions";

type Programme = { id: string; name: string; signedUp: number; alreadyBilled: number; toBill: number };

const inputClass = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-base";

export function InvoiceGenerator({
  institutionId,
  currency,
  periodStart,
  periodEnd,
  periodLabel,
  programmes,
  defaults,
}: {
  institutionId: string;
  currency: string;
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  programmes: Programme[];
  defaults: {
    unitPrice: string;
    usedLastInvoice: boolean;
    taxes: TaxInput[];
    billToName: string;
    billToEmail: string;
    billToAddress: string;
    notes: string;
    dueDate: string;
  };
}) {
  const [state, action, pending] = useActionState(createInvoice.bind(null, institutionId), undefined);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(programmes.filter((p) => p.toBill > 0).map((p) => p.id)));
  const [price, setPrice] = useState(defaults.unitPrice);
  const [taxes, setTaxes] = useState(() =>
    Array.from({ length: MAX_TAX_LINES }, (_, i) => ({
      name: defaults.taxes[i]?.name ?? "",
      percent: defaults.taxes[i] ? String(defaults.taxes[i].percent) : "",
    }))
  );
  const [visibleTaxRows, setVisibleTaxRows] = useState(Math.max(defaults.taxes.length, 0));
  const [billTo, setBillTo] = useState({ name: defaults.billToName, email: defaults.billToEmail, address: defaults.billToAddress });
  const [dueDate, setDueDate] = useState(defaults.dueDate);
  const [notes, setNotes] = useState(defaults.notes);

  const unitPrice = parseMoney(price);
  const included = programmes.filter((p) => chosen.has(p.id) && p.toBill > 0);
  const validTaxes = taxes
    .slice(0, visibleTaxRows)
    .filter((t) => t.name.trim() && Number(t.percent) > 0)
    .map((t) => ({ name: t.name.trim(), percent: Number(t.percent) }));
  const totals = unitPrice ? computeTotals(included.map((p) => p.toBill), unitPrice, validTaxes) : null;
  const money = (minor: number) => formatMoney(minor, currency);
  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="periodStart" value={periodStart} />
      <input type="hidden" name="periodEnd" value={periodEnd} />

      <section className="rounded-lg border border-gray-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-gray-900">Programmes · {periodLabel}</h2>
        <p className="mt-1 text-xs text-gray-500">Untick a programme to bill it separately, for example to a department that pays on its own.</p>
        {programmes.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">This school has no programmes yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-gray-100">
            {programmes.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <label className={`flex items-center gap-2 text-sm ${p.toBill === 0 ? "text-gray-400" : "text-gray-900"}`}>
                  <input
                    type="checkbox"
                    name="programId"
                    value={p.id}
                    checked={chosen.has(p.id) && p.toBill > 0}
                    disabled={p.toBill === 0}
                    onChange={() => toggle(p.id)}
                    className="h-4 w-4"
                  />
                  {p.name}
                </label>
                <span className="text-right text-xs text-gray-500">
                  {p.signedUp} signed up
                  {p.alreadyBilled > 0 && ` · ${p.alreadyBilled} already billed`}
                  {" · "}
                  <span className={p.toBill > 0 ? "font-semibold text-gray-900" : ""}>{p.toBill} to bill</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-5">
        <div className="max-w-xs">
          <label htmlFor="unitPrice" className="block text-sm font-medium text-gray-700">
            Price per student for this period ({currency})
          </label>
          <input id="unitPrice" name="unitPrice" inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
          <p className="mt-1 text-xs text-gray-500">{defaults.usedLastInvoice ? "Prefilled from this school's last invoice." : "Prefilled with the standard price."}</p>
          {price && unitPrice === null && <p className="mt-1 text-xs text-red-600">Enter an amount such as 10 or 12.50.</p>}
        </div>

        <div>
          <p className="text-sm font-medium text-gray-700">Taxes (optional)</p>
          <p className="text-xs text-gray-500">Each is charged as a percentage of the subtotal.</p>
          {taxes.slice(0, visibleTaxRows).map((t, i) => (
            <div key={i} className="mt-2 flex items-center gap-2">
              <input
                name={`taxName${i}`}
                placeholder="e.g. VAT"
                aria-label={`Tax ${i + 1} name`}
                value={t.name}
                onChange={(e) => setTaxes((rows) => rows.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)))}
                className="w-40 rounded-md border border-gray-300 px-3 py-2"
              />
              <input
                name={`taxPercent${i}`}
                inputMode="decimal"
                placeholder="%"
                aria-label={`Tax ${i + 1} percentage`}
                value={t.percent}
                onChange={(e) => setTaxes((rows) => rows.map((r, j) => (j === i ? { ...r, percent: e.target.value } : r)))}
                className="w-20 rounded-md border border-gray-300 px-3 py-2"
              />
              <span className="text-sm text-gray-500">%</span>
              <button
                type="button"
                onClick={() => {
                  setTaxes((rows) => [...rows.filter((_, j) => j !== i), { name: "", percent: "" }]);
                  setVisibleTaxRows((n) => n - 1);
                }}
                className="text-xs text-red-600 hover:underline"
              >
                Remove
              </button>
            </div>
          ))}
          {visibleTaxRows < MAX_TAX_LINES && (
            <button type="button" onClick={() => setVisibleTaxRows((n) => n + 1)} className="mt-2 text-sm font-medium text-blue-600">
              + Add tax
            </button>
          )}
        </div>
      </section>

      <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-gray-900">Bill to</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="billToName" className="block text-sm font-medium text-gray-700">Name</label>
            <input id="billToName" name="billToName" required value={billTo.name} onChange={(e) => setBillTo({ ...billTo, name: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label htmlFor="billToEmail" className="block text-sm font-medium text-gray-700">Email (optional)</label>
            <input id="billToEmail" name="billToEmail" type="email" value={billTo.email} onChange={(e) => setBillTo({ ...billTo, email: e.target.value })} className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="billToAddress" className="block text-sm font-medium text-gray-700">Address (optional)</label>
          <input id="billToAddress" name="billToAddress" value={billTo.address} onChange={(e) => setBillTo({ ...billTo, address: e.target.value })} className={inputClass} />
        </div>
        <div className="max-w-xs">
          <label htmlFor="dueDate" className="block text-sm font-medium text-gray-700">Due date</label>
          <input id="dueDate" name="dueDate" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="notes" className="block text-sm font-medium text-gray-700">Payment details and notes</label>
          <textarea
            id="notes"
            name="notes"
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Bank name, account name and number, mobile money number…"
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-500">Printed at the bottom of the invoice.</p>
        </div>
      </section>

      <section className="rounded-lg border border-blue-200 bg-blue-50 p-5">
        {totals && included.length > 0 ? (
          <dl className="space-y-1 text-sm">
            {included.map((p) => (
              <div key={p.id} className="flex justify-between text-gray-700">
                <dt>
                  {p.name}: {p.toBill} × {money(unitPrice!)}
                </dt>
                <dd>{money(p.toBill * unitPrice!)}</dd>
              </div>
            ))}
            {totals.taxLines.map((t) => (
              <div key={t.name} className="flex justify-between text-gray-700">
                <dt>
                  {t.name} ({t.percent}%)
                </dt>
                <dd>{money(t.amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-blue-200 pt-2 text-base font-semibold text-gray-900">
              <dt>Total</dt>
              <dd>{money(totals.total)}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-gray-600">Choose at least one programme with students to bill, and enter a price.</p>
        )}
      </section>

      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending || !totals || included.length === 0}
          className="rounded-md bg-blue-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60"
        >
          {pending ? "Creating…" : "Create draft invoice"}
        </button>
        <p className="text-xs text-gray-500">You can check the draft and its PDF before issuing it.</p>
      </div>
    </form>
  );
}
