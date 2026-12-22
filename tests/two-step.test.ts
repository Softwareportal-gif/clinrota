// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  codeAt,
  decryptKey,
  encryptKey,
  hashBackupCode,
  isValidProof,
  looksLikeBackupCode,
  matchCode,
  newAuthenticatorKey,
  newBackupCodes,
  twoStepProof,
} from "@/lib/two-step";

// RFC 6238 appendix B: the SHA-1 key "12345678901234567890".
const RFC_KEY = base32Encode(Buffer.from("12345678901234567890"));

beforeAll(() => {
  process.env.AUTH_SECRET ??= "test-secret-for-two-step";
});

describe("authenticator codes", () => {
  it("base32 round-trips", () => {
    expect(RFC_KEY).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode(RFC_KEY).toString()).toBe("12345678901234567890");
    const key = newAuthenticatorKey();
    expect(key).toHaveLength(32);
    expect(base32Encode(base32Decode(key))).toBe(key);
  });

  it("matches the RFC 6238 test values", () => {
    expect(codeAt(RFC_KEY, Math.floor(59 / 30), 8)).toBe("94287082");
    expect(codeAt(RFC_KEY, Math.floor(1111111109 / 30), 8)).toBe("07081804");
    expect(codeAt(RFC_KEY, Math.floor(1234567890 / 30), 8)).toBe("89005924");
    expect(codeAt(RFC_KEY, Math.floor(20000000000 / 30), 8)).toBe("65353130");
  });

  it("accepts the current code and one step either side, once", () => {
    const now = 1234567890 * 1000;
    const step = Math.floor(1234567890 / 30);
    expect(matchCode(RFC_KEY, codeAt(RFC_KEY, step), null, now)).toBe(step);
    expect(matchCode(RFC_KEY, codeAt(RFC_KEY, step - 1), null, now)).toBe(step - 1);
    expect(matchCode(RFC_KEY, codeAt(RFC_KEY, step + 1), null, now)).toBe(step + 1);
    expect(matchCode(RFC_KEY, codeAt(RFC_KEY, step - 2), null, now)).toBeNull();
    // Already used: the same step can't be used again.
    expect(matchCode(RFC_KEY, codeAt(RFC_KEY, step), step, now)).toBeNull();
    expect(matchCode(RFC_KEY, "12345", null, now)).toBeNull();
    expect(matchCode(RFC_KEY, "abcdef", null, now)).toBeNull();
  });
});

describe("stored keys, backup codes and proofs", () => {
  it("encrypts keys so they read back but don't appear in the stored text", () => {
    const key = newAuthenticatorKey();
    const stored = encryptKey(key);
    expect(stored).not.toContain(key);
    expect(decryptKey(stored)).toBe(key);
    expect(encryptKey(key)).not.toBe(stored);
  });

  it("makes distinct backup codes that hash the same however they're typed", () => {
    const codes = newBackupCodes();
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes[0]).toMatch(/^[A-Z0-9]{5}-[A-Z0-9]{5}$/);
    expect(hashBackupCode(codes[0].toLowerCase().replace("-", " "))).toBe(hashBackupCode(codes[0]));
    expect(looksLikeBackupCode(codes[0])).toBe(true);
    expect(looksLikeBackupCode("123456")).toBe(false);
  });

  it("proofs only fit the user and sign-in they were made for", () => {
    const proof = twoStepProof("user-1", "session-1");
    expect(isValidProof("user-1", "session-1", proof)).toBe(true);
    expect(isValidProof("user-1", "session-2", proof)).toBe(false);
    expect(isValidProof("user-2", "session-1", proof)).toBe(false);
    expect(isValidProof("user-1", "session-1", "forged")).toBe(false);
    expect(isValidProof("user-1", "session-1", undefined)).toBe(false);
  });
});
