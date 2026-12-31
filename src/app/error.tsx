"use client";

import { useEffect } from "react";
import { isStaleBuildError, reloadOnceForStaleBuild } from "@/lib/stale-build";

// Shown when a page fails inside the normal layout. A page from an older
// version of Praxxt reloads itself once; anything else offers Try again.
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const stale = isStaleBuildError(error);

  useEffect(() => {
    console.error(error);
    if (stale) reloadOnceForStaleBuild();
  }, [error, stale]);

  const digest = error instanceof Error && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";

  return (
    <main className="flex flex-1 items-center justify-center px-6 py-20">
      <div className="max-w-md text-center">
        {stale ? (
          <>
            <h1 className="text-xl font-bold text-gray-900">Praxxt has been updated</h1>
            <p className="mt-2 text-sm text-gray-600">Loading the latest version…</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-lg px-4 py-2 text-sm font-semibold text-white"
              style={{ backgroundColor: "#17153B" }}
            >
              Reload page
            </button>
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold text-gray-900">This page didn&apos;t load</h1>
            <p className="mt-2 text-sm text-gray-600">
              Check your internet connection and try again. If it keeps happening, email support@praxxt.com.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => retry()}
                className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
                style={{ backgroundColor: "#17153B" }}
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700"
              >
                Reload page
              </button>
            </div>
            {digest && <p className="mt-6 text-xs text-gray-400">Reference: {digest}</p>}
          </>
        )}
      </div>
    </main>
  );
}
