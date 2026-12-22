"use client";

import { useActionState, useState, useTransition } from "react";
import { checkCode, confirmSetup, continueAfterSetup, type CodeState } from "./actions";

const input =
  "block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-center text-lg tracking-[0.3em] text-gray-900 focus:border-[#17153B] focus:outline-none focus:ring-1 focus:ring-[#17153B]";
const button =
  "w-full rounded-lg bg-[#17153B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2A2760] disabled:opacity-60";

function CodeField({ label, allowBackup }: { label: string; allowBackup?: boolean }) {
  return (
    <div>
      <label htmlFor="code" className="block text-sm font-medium text-gray-700">
        {label}
      </label>
      <input
        id="code"
        name="code"
        required
        autoFocus
        autoComplete="one-time-code"
        inputMode={allowBackup ? "text" : "numeric"}
        maxLength={allowBackup ? 11 : 6}
        placeholder={allowBackup ? "ABCDE-12345" : "123456"}
        className={`mt-1.5 ${input}`}
      />
    </div>
  );
}

const ErrorText = ({ state }: { state: CodeState }) =>
  state?.error ? (
    <p role="alert" className="text-sm text-red-600">
      {state.error}
    </p>
  ) : null;

export function CheckCodeForm() {
  const [state, action, pending] = useActionState(checkCode, undefined);
  const [useBackup, setUseBackup] = useState(false);
  return (
    <form action={action} className="mt-5 space-y-4">
      <CodeField
        key={useBackup ? "backup" : "app"}
        label={useBackup ? "Backup code" : "6-digit code"}
        allowBackup={useBackup}
      />
      <ErrorText state={state} />
      <button type="submit" disabled={pending} className={button}>
        {pending ? "Checking..." : "Continue"}
      </button>
      <div className="space-y-1 text-center text-sm">
        <button type="button" onClick={() => setUseBackup(!useBackup)} className="font-medium text-[#D63A74] hover:underline">
          {useBackup ? "Use a code from the app instead" : "Lost your phone? Use a backup code"}
        </button>
        <p className="text-gray-500">
          No backup codes? Ask your coordinator or school administrator to reset your two-step sign-in.
        </p>
      </div>
    </form>
  );
}

export function SetupForm({ qr, manualKey }: { qr: string; manualKey: string }) {
  const [state, action, pending] = useActionState(confirmSetup, undefined);
  if (state?.backupCodes && state.proof) return <BackupCodes codes={state.backupCodes} proof={state.proof} />;

  return (
    <form action={action} className="mt-5 space-y-5">
      <ol className="space-y-4 text-sm text-gray-700">
        <li>
          <strong>1. Get an authenticator app</strong> on your phone, free from the app store: Google
          Authenticator or Microsoft Authenticator.
        </li>
        <li>
          <strong>2. Scan this code</strong> with the app (tap <em>+</em>, then <em>Scan a QR code</em>).
          {/* eslint-disable-next-line @next/next/no-img-element -- a generated data URL, not a static asset */}
          <img src={qr} alt="QR code to add Praxxt to your authenticator app" width={200} height={200} className="mx-auto mt-3 rounded-lg border border-gray-200" />
          <details className="mt-2 text-center text-xs text-gray-500">
            <summary className="cursor-pointer">Can&apos;t scan? Type this key instead</summary>
            <code className="mt-2 block select-all break-all rounded bg-gray-50 px-2 py-1.5 font-mono text-sm text-gray-800">{manualKey}</code>
          </details>
        </li>
        <li>
          <strong>3. Type the 6-digit code</strong> the app now shows for Praxxt.
        </li>
      </ol>
      <CodeField label="6-digit code" />
      <ErrorText state={state} />
      <button type="submit" disabled={pending} className={button}>
        {pending ? "Checking..." : "Turn on two-step sign-in"}
      </button>
    </form>
  );
}

function BackupCodes({ codes, proof }: { codes: string[]; proof: string }) {
  const [saved, setSaved] = useState(false);
  const [going, startGoing] = useTransition();
  const text = `Praxxt backup codes (each works once)\n\n${codes.join("\n")}\n`;
  return (
    <div className="mt-5 space-y-4">
      <div className="rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-800">Two-step sign-in is on.</div>
      <p className="text-sm text-gray-700">
        <strong>Save these backup codes.</strong> If you lose your phone, each one lets you sign in once. They
        won&apos;t be shown again.
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3 font-mono text-sm text-gray-900">
        {codes.map((code) => (
          <li key={code} className="text-center">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <button type="button" onClick={() => navigator.clipboard?.writeText(text)} className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
          Copy
        </button>
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
          download="praxxt-backup-codes.txt"
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-center text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Download
        </a>
      </div>
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="mt-0.5" />
        I&apos;ve saved my backup codes somewhere safe.
      </label>
      <button type="button" disabled={!saved || going} onClick={() => startGoing(() => continueAfterSetup(proof))} className={button}>
        {going ? "Opening..." : "Continue to Praxxt"}
      </button>
    </div>
  );
}
