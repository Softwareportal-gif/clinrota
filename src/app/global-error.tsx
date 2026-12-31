"use client";

import { useEffect } from "react";
import { isStaleBuildError, reloadOnceForStaleBuild } from "@/lib/stale-build";

// Shown when even the root layout fails. It replaces the whole document,
// so it brings its own <html> and styles. A page from an older version of
// Praxxt reloads itself once; anything else offers Reload.
export default function GlobalError({ error }: { error: unknown; retry: () => void }) {
  const stale = isStaleBuildError(error);

  useEffect(() => {
    console.error(error);
    if (stale) reloadOnceForStaleBuild();
  }, [error, stale]);

  const button = (
    <button
      type="button"
      onClick={() => window.location.reload()}
      style={{ marginTop: 12, border: 0, borderRadius: 8, padding: "10px 18px", fontWeight: 600, fontSize: 14, color: "#fff", background: "#17153B", cursor: "pointer" }}
    >
      Reload page
    </button>
  );

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif", color: "#17153B" }}>
        <title>Praxxt</title>
        <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ maxWidth: 420, textAlign: "center" }}>
            {stale ? (
              <>
                <h1 style={{ fontSize: 20, margin: 0 }}>Praxxt has been updated</h1>
                <p style={{ fontSize: 14, color: "#55536E" }}>Loading the latest version…</p>
                {button}
              </>
            ) : (
              <>
                <h1 style={{ fontSize: 20, margin: 0 }}>This page didn&apos;t load</h1>
                <p style={{ fontSize: 14, color: "#55536E", lineHeight: 1.5 }}>
                  Check your internet connection and reload. If it keeps happening, email support@praxxt.com.
                </p>
                {button}
              </>
            )}
          </div>
        </main>
      </body>
    </html>
  );
}
