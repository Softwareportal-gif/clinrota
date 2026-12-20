"use client";

import { useActionState, useState } from "react";
import { createUnitEvaluationRequest } from "../actions";
import { ACCENT, BORDER, INK, TEXT_SECONDARY } from "../../dashboard-sections/colors";

export type RotationOption = {
  id: string;
  label: string;
  minDate: string;
  maxDate: string;
  defaultStart: string;
  defaultEnd: string;
  units: string[];
};

const inputClass = "mt-1 block w-full rounded-lg border px-3 py-2 text-base sm:text-sm";
const labelClass = "block text-sm font-semibold";

export function RequestForm({ rotations, initialRotationId }: { rotations: RotationOption[]; initialRotationId: string }) {
  const [rotationId, setRotationId] = useState(initialRotationId);
  const [state, formAction, isPending] = useActionState(createUnitEvaluationRequest, undefined);
  const rotation = rotations.find((r) => r.id === rotationId) ?? rotations[0];
  // Controlled, so a server-side error doesn't wipe what was typed (React
  // resets uncontrolled fields after a form action).
  const [unitName, setUnitName] = useState("");
  const [periodStart, setPeriodStart] = useState(rotation.defaultStart);
  const [periodEnd, setPeriodEnd] = useState(rotation.defaultEnd);
  const [evaluatorName, setEvaluatorName] = useState("");
  const [evaluatorEmail, setEvaluatorEmail] = useState("");

  function chooseRotation(id: string) {
    const next = rotations.find((r) => r.id === id) ?? rotations[0];
    setRotationId(next.id);
    setPeriodStart(next.defaultStart);
    setPeriodEnd(next.defaultEnd);
  }

  return (
    <form action={formAction} className="space-y-5 rounded-2xl bg-white p-6" style={{ border: `1px solid ${BORDER}` }}>
      {rotations.length > 1 ? (
        <div>
          <label htmlFor="rotationId" className={labelClass} style={{ color: INK }}>Placement</label>
          <select
            id="rotationId"
            name="rotationId"
            value={rotationId}
            onChange={(e) => chooseRotation(e.target.value)}
            className={inputClass}
            style={{ borderColor: BORDER }}
          >
            {rotations.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </div>
      ) : (
        <input type="hidden" name="rotationId" value={rotation.id} />
      )}

      <div>
        <label htmlFor="unitName" className={labelClass} style={{ color: INK }}>Unit or ward</label>
        <input
          id="unitName"
          name="unitName"
          value={unitName}
          onChange={(e) => setUnitName(e.target.value)}
          list="unit-options"
          required
          maxLength={80}
          placeholder="e.g. Surgical Ward"
          className={inputClass}
          style={{ borderColor: BORDER }}
        />
        <datalist id="unit-options">
          {rotation.units.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <p className="mt-1 text-xs" style={{ color: TEXT_SECONDARY }}>
          Use the same ward name you chose when logging cases, so they&apos;re included for approval.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="periodStart" className={labelClass} style={{ color: INK }}>First day</label>
          <input
            id="periodStart"
            name="periodStart"
            type="date"
            required
            min={rotation.minDate}
            max={rotation.maxDate}
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
            className={inputClass}
            style={{ borderColor: BORDER }}
          />
        </div>
        <div>
          <label htmlFor="periodEnd" className={labelClass} style={{ color: INK }}>Last day</label>
          <input
            id="periodEnd"
            name="periodEnd"
            type="date"
            required
            min={rotation.minDate}
            max={rotation.maxDate}
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            className={inputClass}
            style={{ borderColor: BORDER }}
          />
        </div>
      </div>

      <div>
        <label htmlFor="evaluatorName" className={labelClass} style={{ color: INK }}>In-charge&apos;s name</label>
        <input
          id="evaluatorName"
          name="evaluatorName"
          value={evaluatorName}
          onChange={(e) => setEvaluatorName(e.target.value)}
          required
          maxLength={100}
          placeholder="e.g. Sister Akosua Mensah"
          className={inputClass}
          style={{ borderColor: BORDER }}
        />
      </div>

      <div>
        <label htmlFor="evaluatorEmail" className={labelClass} style={{ color: INK }}>In-charge&apos;s email</label>
        <input
          id="evaluatorEmail"
          name="evaluatorEmail"
          value={evaluatorEmail}
          onChange={(e) => setEvaluatorEmail(e.target.value)}
          type="email"
          required
          maxLength={200}
          autoComplete="off"
          className={inputClass}
          style={{ borderColor: BORDER }}
        />
      </div>

      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        style={{ background: ACCENT }}
      >
        {isPending ? "Sending…" : "Send request"}
      </button>
    </form>
  );
}
