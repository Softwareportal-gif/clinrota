import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { normalizeVerifyCode } from "@/lib/placement-letter";
import { CodeForm, VerifyShell } from "./shell";

export const metadata: Metadata = {
  title: "Check a letter · Praxxt",
  robots: { index: false, follow: false },
};

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const normalized = code ? normalizeVerifyCode(code) : null;
  if (normalized) redirect(`/verify/${normalized}`);

  return (
    <VerifyShell>
      <section className="space-y-4 rounded-2xl border border-[#ECEBF5] bg-white p-6">
        <h1 className="text-lg font-bold text-[#17153B]">Check a letter</h1>
        <p className="text-sm text-[#5E5C7A]">
          Enter the verification code printed on a placement or eligibility letter, or scan its QR code, to confirm the school issued it through Praxxt.
        </p>
        {code && <p className="text-sm text-red-700">That isn&apos;t a valid code. Codes look like PX-7K3M-Q9DZ.</p>}
        <CodeForm defaultValue={code} />
      </section>
    </VerifyShell>
  );
}
