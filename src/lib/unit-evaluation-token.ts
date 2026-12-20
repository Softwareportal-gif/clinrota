import { createHmac, timingSafeEqual } from "node:crypto";
import { appBaseUrl } from "@/lib/app-url";

// Unit evaluation links are `<requestId>.<signature>`, signed with the server
// secret over the request id and its linkVersion. Nothing secret is stored,
// the student can show the same link again as a QR code, and bumping
// linkVersion retires every link sent before.

const SIGNATURE_LENGTH = 27; // base64url chars, ~160 bits

function secret(): string {
  const value = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is not set.");
  return value;
}

function sign(id: string, linkVersion: number): string {
  return createHmac("sha256", secret())
    .update(`unit-evaluation:${id}:${linkVersion}`)
    .digest("base64url")
    .slice(0, SIGNATURE_LENGTH);
}

export function unitEvaluationToken(request: { id: string; linkVersion: number }): string {
  return `${request.id}.${sign(request.id, request.linkVersion)}`;
}

export function unitEvaluationUrl(request: { id: string; linkVersion: number }): string {
  return `${appBaseUrl()}/e/${unitEvaluationToken(request)}`;
}

// The request id a token claims, before its signature is checked.
export function tokenRequestId(token: string): string | null {
  const [id, signature, extra] = token.split(".");
  if (!id || !signature || extra !== undefined || id.length > 64) return null;
  return id;
}

export function isValidToken(token: string, request: { id: string; linkVersion: number }): boolean {
  const signature = token.split(".")[1] ?? "";
  const expected = sign(request.id, request.linkVersion);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
