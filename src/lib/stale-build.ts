// A page from an older version of Praxxt (an open tab from before an
// update, or a copy the offline cache kept) asks the server for script
// files and form actions that the new version no longer has. Loading the
// page again fetches the current version and fixes it, so the error pages
// do that once instead of showing "This page couldn't load".

const STALE_MESSAGE =
  /Loading chunk [\w-]+ failed|Loading CSS chunk [\w-]+ failed|Failed to fetch dynamically imported module|Server Action .* was not found/i;

export function isStaleBuildError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "ChunkLoadError" || error.name === "UnrecognizedActionError" || STALE_MESSAGE.test(error.message);
}

const RELOADED_AT = "praxxt:stale-build-reload";

// Reloads the page, at most once every 30 seconds, so a page that keeps
// failing stays on its error page instead of reloading forever.
export function reloadOnceForStaleBuild(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch {
    // No sessionStorage (private mode): reload anyway; the browser's own
    // reload loop protection is the backstop.
  }
  window.location.reload();
  return true;
}
