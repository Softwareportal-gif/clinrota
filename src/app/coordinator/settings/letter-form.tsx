"use client";

import { useActionState } from "react";
import { saveLetterSettings, type SettingsState } from "./actions";

const field = "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

export function LetterSettingsForm({
  initial,
  signatureDataUrl,
  defaultPrefix,
  titlePlaceholder = "Clinical Coordinator",
  showPrefix = true,
}: {
  initial: { letterTitle: string; phone: string; letterRefPrefix: string };
  signatureDataUrl: string | null;
  defaultPrefix: string;
  titlePlaceholder?: string;
  // The programme reference prefix is the clinical coordinator's to set.
  showPrefix?: boolean;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveLetterSettings, undefined);

  return (
    <form action={action} className="space-y-5">
      <div>
        <label className="block text-sm font-medium text-gray-700">Your signature</label>
        <p className="mt-0.5 text-xs text-gray-500">
          Sign on white paper, photograph or scan it, and crop it close. PNG or JPG, max 1 MB. Without one, the letter leaves space to sign
          by hand.
        </p>
        {signatureDataUrl && (
          <div className="mt-2 mb-2 flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={signatureDataUrl} alt="Your current signature" className="h-14 rounded border border-gray-200 bg-white object-contain p-1" />
            <label className="flex items-center gap-1.5 text-xs text-gray-600">
              <input type="checkbox" name="removeSignature" /> Remove it
            </label>
          </div>
        )}
        <input
          type="file"
          name="signature"
          accept="image/png,image/jpeg"
          className="mt-1 block w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-blue-700 hover:file:bg-blue-100"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="letterTitle" className="block text-sm font-medium text-gray-700">Your title on letters</label>
          <input id="letterTitle" name="letterTitle" defaultValue={initial.letterTitle} placeholder={titlePlaceholder} className={field} />
        </div>
        <div>
          <label htmlFor="phone" className="block text-sm font-medium text-gray-700">Phone for enquiries</label>
          <input id="phone" name="phone" type="tel" defaultValue={initial.phone} placeholder="024 000 0000" className={field} />
        </div>
      </div>

      {showPrefix && (
        <div>
          <label htmlFor="letterRefPrefix" className="block text-sm font-medium text-gray-700">Reference prefix</label>
          <p className="mt-0.5 text-xs text-gray-500">
            Placement letters are numbered {initial.letterRefPrefix || defaultPrefix}/CP/{new Date().getFullYear()}/001, 002, and so on;
            eligibility letters {initial.letterRefPrefix || defaultPrefix}/EL/…. Leave empty to use {defaultPrefix}.
          </p>
          <input id="letterRefPrefix" name="letterRefPrefix" defaultValue={initial.letterRefPrefix} placeholder={defaultPrefix} className={`${field} uppercase`} />
        </div>
      )}

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">
          {pending ? "Saving…" : "Save letter details"}
        </button>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.done && <p className="text-sm text-green-700">{state.done}</p>}
      </div>
    </form>
  );
}
