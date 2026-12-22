import type { Metadata } from "next";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLE_HOME } from "@/lib/role-routes";
import { Wordmark } from "@/components/wordmark";
import { LogoutButton } from "@/components/logout-button";
import { authenticatorLink, decryptKey, encryptKey, groupedKey, newAuthenticatorKey } from "@/lib/two-step";
import { CheckCodeForm, SetupForm } from "./two-step-forms";

export const metadata: Metadata = { title: "Two-step sign-in" };

// The second step of every sign-in (src/proxy.ts sends people here until
// it's done). First time: scan a QR code into an authenticator app and
// type one code to confirm. After that: type the app's current code.
export default async function TwoStepPage() {
  const session = await auth();
  if (session?.user) redirect(ROLE_HOME[session.user.role]);
  const pending = session?.twoStepPending;
  if (!pending) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: pending.id },
    select: { email: true, twoStepKey: true, twoStepPendingKey: true },
  });

  let body: React.ReactNode;
  if (!user) {
    body = <p className="text-sm text-gray-600">This account no longer exists. Sign out, then sign in with another account.</p>;
  } else if (user.twoStepKey) {
    body = (
      <>
        <h1 className="text-xl font-bold text-gray-900">Enter your sign-in code</h1>
        <p className="mt-2 text-sm text-gray-600">
          Open your authenticator app and type the 6-digit code shown for <strong>Praxxt</strong>.
        </p>
        <CheckCodeForm />
      </>
    );
  } else {
    // Keep the same key across reloads until it's confirmed, so a scanned
    // QR code stays valid.
    let key: string;
    if (user.twoStepPendingKey) {
      key = decryptKey(user.twoStepPendingKey);
    } else {
      key = newAuthenticatorKey();
      await prisma.user.update({ where: { id: pending.id }, data: { twoStepPendingKey: encryptKey(key) } });
    }
    const qr = await QRCode.toDataURL(authenticatorLink(user.email, key), { margin: 1, width: 200 });
    body = (
      <>
        <h1 className="text-xl font-bold text-gray-900">Set up two-step sign-in</h1>
        <p className="mt-2 text-sm text-gray-600">
          Praxxt now asks for a code from your phone each time you sign in, so nobody can get in with your
          password alone. This takes about a minute, once.
        </p>
        <SetupForm qr={qr} manualKey={groupedKey(key)} />
      </>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8F7FF] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Wordmark size={26} />
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-7 shadow-sm">{body}</div>
        <div className="mt-5 flex items-center justify-center gap-3 text-sm text-gray-500">
          {user?.email && <span>Signed in as {user.email}</span>}
          <LogoutButton variant="quiet" />
        </div>
      </div>
    </main>
  );
}
