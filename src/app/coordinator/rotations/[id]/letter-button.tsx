"use client";

import { useState, useTransition } from "react";
import { createLetterForRotation } from "./actions";

export function CreateLetterButton({ rotationId }: { rotationId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setError((await createLetterForRotation(rotationId)).error ?? null))}
        className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {pending ? "Making the letter…" : "Create placement letter"}
      </button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}
