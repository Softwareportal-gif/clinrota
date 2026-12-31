import { describe, expect, it } from "vitest";
import { isStaleBuildError } from "@/lib/stale-build";

describe("isStaleBuildError", () => {
  it("recognises a script file from an older version that no longer exists", () => {
    const e = new Error("Loading chunk 3337 failed.\n(error: http://localhost:3001/_next/static/chunks/3337-8ccf1b7e1c3405fe.js)");
    e.name = "ChunkLoadError";
    expect(isStaleBuildError(e)).toBe(true);
  });

  it("recognises a missing stylesheet or dynamic import", () => {
    expect(isStaleBuildError(new Error("Loading CSS chunk 12 failed."))).toBe(true);
    expect(isStaleBuildError(new TypeError("Failed to fetch dynamically imported module: /_next/static/chunks/x.js"))).toBe(true);
  });

  it("recognises a form from an older version whose action is gone", () => {
    const e = new Error('Server Action "7f3a" was not found on the server.');
    e.name = "UnrecognizedActionError";
    expect(isStaleBuildError(e)).toBe(true);
  });

  it("leaves real errors alone", () => {
    expect(isStaleBuildError(new Error("Cannot read properties of undefined (reading 'name')"))).toBe(false);
    expect(isStaleBuildError("Loading chunk 1 failed")).toBe(false);
    expect(isStaleBuildError(null)).toBe(false);
  });
});
