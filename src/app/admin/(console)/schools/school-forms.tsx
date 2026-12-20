"use client";

import { useActionState, useState, useTransition } from "react";
import { COUNTRIES } from "@/lib/countries";
import { createSchool, setSchoolActive, updateSchool } from "./actions";

const inputClass = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-base";

type SchoolValues = { name: string; location: string; country: string; contactEmail: string; contactPhone: string };

function SchoolFields({ values, onChange }: { values: SchoolValues; onChange: (v: SchoolValues) => void }) {
  const set = (key: keyof SchoolValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...values, [key]: e.target.value });
  const currency = COUNTRIES.find((c) => c.code === values.country)?.currency;
  return (
    <>
      <div>
        <label htmlFor="name" className="block text-sm font-medium text-gray-700">School name</label>
        <input id="name" name="name" required value={values.name} onChange={set("name")} placeholder="e.g. Accra College of Health Sciences" className={inputClass} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="location" className="block text-sm font-medium text-gray-700">Town or city</label>
          <input id="location" name="location" value={values.location} onChange={set("location")} className={inputClass} />
        </div>
        <div>
          <label htmlFor="country" className="block text-sm font-medium text-gray-700">Country</label>
          <select id="country" name="country" value={values.country} onChange={set("country")} className={inputClass}>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </select>
          {currency && <p className="mt-1 text-xs text-gray-500">Invoiced in {currency}</p>}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contactEmail" className="block text-sm font-medium text-gray-700">School email (optional)</label>
          <input id="contactEmail" name="contactEmail" type="email" value={values.contactEmail} onChange={set("contactEmail")} className={inputClass} />
        </div>
        <div>
          <label htmlFor="contactPhone" className="block text-sm font-medium text-gray-700">School phone (optional)</label>
          <input id="contactPhone" name="contactPhone" type="tel" value={values.contactPhone} onChange={set("contactPhone")} className={inputClass} />
        </div>
      </div>
    </>
  );
}

export function NewSchoolForm() {
  const [state, action, pending] = useActionState(createSchool, undefined);
  // Controlled, so a server error doesn't wipe what was typed.
  const [school, setSchool] = useState<SchoolValues>({ name: "", location: "", country: "GH", contactEmail: "", contactPhone: "" });
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");

  return (
    <form action={action} className="space-y-6">
      <fieldset className="space-y-4 rounded-lg border border-gray-200 bg-white p-5">
        <legend className="px-1 text-sm font-semibold text-gray-900">School</legend>
        <SchoolFields values={school} onChange={setSchool} />
      </fieldset>
      <fieldset className="space-y-4 rounded-lg border border-gray-200 bg-white p-5">
        <legend className="px-1 text-sm font-semibold text-gray-900">First administrator</legend>
        <p className="text-sm text-gray-600">
          They&apos;re emailed a link to sign in, then add the school&apos;s programmes and a clinical coordinator for each.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="adminName" className="block text-sm font-medium text-gray-700">Full name</label>
            <input id="adminName" name="adminName" required value={adminName} onChange={(e) => setAdminName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="adminEmail" className="block text-sm font-medium text-gray-700">Email</label>
            <input id="adminEmail" name="adminEmail" type="email" required value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="adminPassword" className="block text-sm font-medium text-gray-700">Temporary password (optional)</label>
          <input id="adminPassword" name="adminPassword" type="password" minLength={8} autoComplete="new-password" className={inputClass} />
          <p className="mt-1 text-xs text-gray-500">Only if email isn&apos;t working yet; share it with them yourself.</p>
        </div>
      </fieldset>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="rounded-md bg-blue-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Adding school…" : "Add school and invite administrator"}
      </button>
    </form>
  );
}

export function EditSchoolForm({ institutionId, initial }: { institutionId: string; initial: SchoolValues }) {
  const [state, action, pending] = useActionState(updateSchool.bind(null, institutionId), undefined);
  const [school, setSchool] = useState(initial);
  return (
    <details className="rounded-lg border border-gray-200 bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-blue-600">Edit school details</summary>
      <form action={action} className="space-y-4 border-t border-gray-100 p-4">
        <SchoolFields values={school} onChange={setSchool} />
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
        <button type="submit" disabled={pending} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
      </form>
    </details>
  );
}

export function SchoolStatusButton({ institutionId, isActive, name }: { institutionId: string; isActive: boolean; name: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toggle = () => {
    const question = isActive
      ? `Suspend ${name}? Nobody at the school will be able to sign in until you reactivate it. Nothing is deleted.`
      : `Reactivate ${name}? Its users will be able to sign in again.`;
    if (!window.confirm(question)) return;
    start(async () => setError((await setSchoolActive(institutionId, !isActive)).error ?? null));
  };
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className={`rounded-md border px-3 py-1.5 text-xs font-medium disabled:opacity-60 ${
          isActive ? "border-red-200 text-red-700 hover:bg-red-50" : "border-green-200 text-green-700 hover:bg-green-50"
        }`}
      >
        {pending ? "Saving…" : isActive ? "Suspend school" : "Reactivate school"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
