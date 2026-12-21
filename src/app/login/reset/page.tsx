import Link from "next/link";
import type { Metadata } from "next";
import { Wordmark } from "@/components/wordmark";
import { resetTokenUserId } from "@/lib/password-reset";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token = "" } = await searchParams;
  const valid = (await resetTokenUserId(token)) !== null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-6 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" aria-label="Praxxt home" className="mb-8 flex w-fit items-center">
          <Wordmark size={24} />
        </Link>
        {valid ? (
          <>
            <h1 className="text-2xl font-semibold text-gray-900">Choose a new password</h1>
            <p className="mt-2 text-sm text-gray-600">Use at least 8 characters. You&apos;ll sign in with it next.</p>
            <div className="mt-6">
              <ResetForm token={token} />
            </div>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold text-gray-900">This link doesn&apos;t work any more</h1>
            <p className="mt-2 text-sm text-gray-600">
              Reset links work once and expire after 1 hour. Ask for a new one and use the latest email.
            </p>
            <Link
              href="/login/forgot"
              className="mt-6 inline-block rounded-md bg-blue-600 px-4 py-3 text-base font-medium text-white"
            >
              Send a new link
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
