import Link from "next/link";
import type { Metadata } from "next";
import { Wordmark } from "@/components/wordmark";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-6 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" aria-label="Praxxt home" className="mb-8 flex w-fit items-center">
          <Wordmark size={24} />
        </Link>
        <h1 className="text-2xl font-semibold text-gray-900">Forgot your password?</h1>
        <p className="mt-2 text-sm text-gray-600">
          Enter the email address your account uses. We&apos;ll email you a link to choose a new password.
          This also works if you have never set a password.
        </p>
        <div className="mt-6">
          <ForgotForm />
        </div>
        <p className="mt-6 text-sm text-gray-500">
          <Link href="/login" className="font-semibold text-gray-700 underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
