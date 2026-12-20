"use client";

import { useActionState, useState } from "react";
import { createPlacementBatch } from "../actions";

const input = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm";

export function UploadForm({ cohorts }: { cohorts: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(createPlacementBatch, undefined);
  // Controlled, so a server error doesn't wipe what was entered.
  const [source, setSource] = useState<"sheet" | "portal">("sheet");
  const [cohortId, setCohortId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [usePortal, setUsePortal] = useState(true);

  return (
    <form action={action} className="space-y-5 rounded-lg border border-gray-200 bg-white p-5">
      <fieldset>
        <legend className="text-sm font-medium text-gray-700">Where do students&apos; choices come from?</legend>
        <div className="mt-2 space-y-2 text-sm">
          <label className="flex items-start gap-2">
            <input type="radio" name="source" value="sheet" checked={source === "sheet"} onChange={() => setSource("sheet")} className="mt-1" />
            <span>
              <span className="font-medium text-gray-900">An Excel or CSV list</span>
              <span className="block text-gray-500">One row per student, with their preferred hospitals.</span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="source" value="portal" checked={source === "portal"} onChange={() => setSource("portal")} className="mt-1" />
            <span>
              <span className="font-medium text-gray-900">Students&apos; Rotation Preferences on the portal</span>
              <span className="block text-gray-500">Every student in a level, using the wishlist they submitted.</span>
            </span>
          </label>
        </div>
      </fieldset>

      {source === "sheet" && (
        <div className="space-y-3">
          <div>
            <label htmlFor="file" className="block text-sm font-medium text-gray-700">
              Student list
            </label>
            <input id="file" name="file" type="file" accept=".xlsx,.csv" required className="mt-1 block w-full text-sm" />
            <p className="mt-1 text-xs text-gray-500">
              Columns: <b>Email</b> or <b>Student ID</b>, then <b>1st choice</b>, <b>2nd choice</b>, <b>3rd choice</b>{" "}
              (hospital names). A name column is optional.{" "}
              <a href="/coordinator/placements/template" download className="font-medium text-blue-600 underline">
                Download the template
              </a>
            </p>
          </div>
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" name="usePortal" checked={usePortal} onChange={(e) => setUsePortal(e.target.checked)} className="mt-1" />
            <span>When a row has no hospital, use that student&apos;s Rotation Preferences from the portal</span>
          </label>
        </div>
      )}

      <div>
        <label htmlFor="cohortId" className="block text-sm font-medium text-gray-700">
          Level {source === "sheet" && <span className="font-normal text-gray-500">(optional, to check the list)</span>}
        </label>
        <select
          id="cohortId"
          name="cohortId"
          value={cohortId}
          onChange={(e) => setCohortId(e.target.value)}
          required={source === "portal"}
          className={input}
        >
          <option value="">{source === "portal" ? "Choose a level" : "Any level"}</option>
          {cohorts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="startDate" className="block text-sm font-medium text-gray-700">
            Placement starts
          </label>
          <input id="startDate" name="startDate" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor="endDate" className="block text-sm font-medium text-gray-700">
            Placement ends
          </label>
          <input id="endDate" name="endDate" type="date" required min={startDate || undefined} value={endDate} onChange={(e) => setEndDate(e.target.value)} className={input} />
        </div>
      </div>

      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}

      <button type="submit" disabled={pending} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Working out placements…" : "Propose placements"}
      </button>
    </form>
  );
}
