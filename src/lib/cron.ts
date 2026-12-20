import { NextResponse } from "next/server";

// Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Without the secret
// configured the jobs refuse to run, rather than letting anyone trigger
// mass emails by calling the URL.
export function cronAuthError(request: Request): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[cron] CRON_SECRET is not set; refusing to run.");
    return NextResponse.json({ error: "Cron is not configured." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
