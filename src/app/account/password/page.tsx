import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLE_HOME } from "@/lib/role-routes";
import { Wordmark } from "@/components/wordmark";
import { ChangePasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Change password" };

// Any signed-in account can change its own password here.
export default async function ChangePasswordPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { email: true, passwordHash: true } });
  if (!user) redirect("/login");

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8F7FF] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Wordmark size={26} />
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-7 shadow-sm">
          <h1 className="text-xl font-bold text-gray-900">{user.passwordHash ? "Change your password" : "Set a password"}</h1>
          <p className="mb-5 mt-2 text-sm text-gray-600">For {user.email}. Use at least 8 characters.</p>
          <ChangePasswordForm hasPassword={!!user.passwordHash} />
        </div>
        <p className="mt-5 text-center text-sm">
          <Link href={ROLE_HOME[session.user.role]} className="font-medium text-[#D63A74] hover:underline">
            Back to Praxxt
          </Link>
        </p>
      </div>
    </main>
  );
}
