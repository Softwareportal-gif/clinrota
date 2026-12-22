import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import type { Role } from "@/generated/prisma/client";

// Two-step sign-in with an authenticator app (Google Authenticator,
// Microsoft Authenticator and the like): standard time-based codes
// (RFC 6238, SHA-1, 6 digits, 30 seconds), which every such app reads from
// an otpauth:// QR code.

// Praxxt Anatomy learners are members of the public buying a study tool,
// not school accounts; clinical supervisors are busy ward staff who sign
// in between patients. Both sign in with a password or emailed link alone.
export const TWO_STEP_EXEMPT_ROLES: readonly Role[] = ["LEARNER", "SUPERVISOR"];

export const needsTwoStep = (role: Role | undefined) => !!role && !TWO_STEP_EXEMPT_ROLES.includes(role);

const STEP_SECONDS = 30;
const DIGITS = 6;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  const clean = text.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index === -1) throw new Error("Not a base32 key");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

// A new authenticator key: 160 random bits, as the apps expect.
export const newAuthenticatorKey = () => base32Encode(randomBytes(20));

export function codeAt(key: string, step: number, digits = DIGITS): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac("sha1", base32Decode(key)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const binary = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return binary.toString().padStart(digits, "0");
}

export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

// The time step a typed code belongs to, allowing one step either way for a
// phone clock that is slightly off, or null if it doesn't match. A step at
// or before `lastUsedStep` is refused, so a code can't be used twice.
export function matchCode(key: string, code: string, lastUsedStep: number | null, now = Date.now()): number | null {
  const typed = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(typed)) return null;
  const step = currentStep(now);
  for (const candidate of [step, step - 1, step + 1]) {
    if (lastUsedStep !== null && candidate <= lastUsedStep) continue;
    const expected = codeAt(key, candidate);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(typed))) return candidate;
  }
  return null;
}

export function authenticatorLink(email: string, key: string): string {
  const label = encodeURIComponent(`Praxxt:${email}`);
  return `otpauth://totp/${label}?secret=${key}&issuer=Praxxt&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

// The key shown for typing in by hand, in groups of four.
export const groupedKey = (key: string) => key.match(/.{1,4}/g)?.join(" ") ?? key;

function secret(): string {
  const value = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is not set");
  return value;
}

// Authenticator keys are stored encrypted (AES-256-GCM), so a copy of the
// database alone doesn't give anyone the codes.
const encryptionKey = () => createHash("sha256").update(`praxxt-two-step-key:${secret()}`).digest();

export function encryptKey(key: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(key, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function decryptKey(stored: string): string {
  const [iv, tag, data] = stored.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

// Backup codes, for when the phone is lost: each works once. Only their
// hashes are stored; the codes are shown to the person once, at setup.
const BACKUP_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const BACKUP_CODE_COUNT = 8;

export function newBackupCodes(): string[] {
  return Array.from({ length: BACKUP_CODE_COUNT }, () => {
    const chars = Array.from({ length: 10 }, () => BACKUP_ALPHABET[randomInt(BACKUP_ALPHABET.length)]).join("");
    return `${chars.slice(0, 5)}-${chars.slice(5)}`;
  });
}

const normaliseBackupCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const hashBackupCode = (code: string) => createHash("sha256").update(normaliseBackupCode(code)).digest("hex");
export const looksLikeBackupCode = (code: string) => normaliseBackupCode(code).length === 10;

// Proof, handed to the session after a correct code, that this sign-in
// (identified by its random session id) passed the second step. Only the
// server can make it, so a session can't mark itself as checked.
export function twoStepProof(userId: string, sessionId: string): string {
  return createHmac("sha256", secret()).update(`two-step:${userId}:${sessionId}`).digest("hex");
}

export function isValidProof(userId: string, sessionId: string, proof: unknown): boolean {
  if (typeof proof !== "string") return false;
  const expected = Buffer.from(twoStepProof(userId, sessionId));
  const given = Buffer.from(proof);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
