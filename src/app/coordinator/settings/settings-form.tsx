"use client";

import { useActionState } from "react";
import { saveInstitutionSettings, type SettingsState } from "./actions";

const field = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

export function SettingsForm({
  initial,
  logoUrl,
}: {
  initial: {
    address: string;
    certificateSignatoryName: string;
    certificateSignatoryTitle: string;
    departmentName: string;
  };
  logoUrl: string | null;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveInstitutionSettings, undefined);

  return (
    <form action={action} className="space-y-6" encType="multipart/form-data">
      {/* Logo */}
      <div>
        <label className="block text-sm font-medium text-gray-700">Institution logo</label>
        <p className="mt-0.5 text-xs text-gray-500">Appears on supervisor certificates. PNG or JPG, max 4MB.</p>
        {logoUrl && (
          <div className="mt-2 mb-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logoUrl} alt="Current logo" className="h-16 object-contain rounded border border-gray-200 p-1" />
            <p className="mt-1 text-xs text-gray-400">Current logo — upload a new file to replace it.</p>
          </div>
        )}
        <input
          type="file"
          name="logo"
          accept="image/png,image/jpeg"
          className="mt-1 block w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-blue-700 hover:file:bg-blue-100"
        />
      </div>

      {/* Department */}
      <div>
        <label htmlFor="departmentName" className="block text-sm font-medium text-gray-700">Department name</label>
        <p className="mt-0.5 text-xs text-gray-500">e.g. "Department of Nursing" — printed on certificates below the institution name.</p>
        <input
          id="departmentName"
          name="departmentName"
          type="text"
          defaultValue={initial.departmentName}
          placeholder="Department of Nursing"
          className={field}
        />
      </div>

      {/* Address */}
      <div>
        <label htmlFor="address" className="block text-sm font-medium text-gray-700">Institution address</label>
        <p className="mt-0.5 text-xs text-gray-500">Printed at the bottom of supervisor certificates.</p>
        <textarea
          id="address"
          name="address"
          rows={2}
          defaultValue={initial.address}
          placeholder="University of Ghana, Legon, Accra, Ghana"
          className={field}
        />
      </div>

      {/* Signatory */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="certificateSignatoryName" className="block text-sm font-medium text-gray-700">Signatory name</label>
          <p className="mt-0.5 text-xs text-gray-500">e.g. "Dr. Ama Owusu"</p>
          <input
            id="certificateSignatoryName"
            name="certificateSignatoryName"
            type="text"
            defaultValue={initial.certificateSignatoryName}
            placeholder="Dr. Ama Owusu"
            className={field}
          />
        </div>
        <div>
          <label htmlFor="certificateSignatoryTitle" className="block text-sm font-medium text-gray-700">Signatory title</label>
          <p className="mt-0.5 text-xs text-gray-500">e.g. "Programme Director"</p>
          <input
            id="certificateSignatoryTitle"
            name="certificateSignatoryTitle"
            type="text"
            defaultValue={initial.certificateSignatoryTitle}
            placeholder="Programme Director"
            className={field}
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save settings"}
        </button>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.done && <p className="text-sm text-green-700">{state.done}</p>}
      </div>
    </form>
  );
}
