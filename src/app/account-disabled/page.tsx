import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { accountBlockReason } from "@/lib/account-access";
import { ROLE_HOME } from "@/lib/role-routes";
import { LogoutButton } from "@/components/logout-button";

export const metadata: Metadata = { title: "Account unavailable" };

// Where requireRole sends a signed-in user whose account was deactivated or
// whose school Praxxt suspended.
export default async function AccountDisabledPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const reason = await accountBlockReason(session.user.id);
  if (!reason) redirect(ROLE_HOME[session.user.role]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md space-y-4 rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <h1 className="text-lg font-bold text-gray-900">
          {reason === "school" ? "Your school's access is paused" : "Your account is turned off"}
        </h1>
        <p className="text-sm text-gray-600">
          {reason === "account"
            ? "Your account has been deactivated. If you think this is a mistake, contact your coordinator or school administrator."
            : session.user.role === "SCHOOL_ADMIN"
              ? "Praxxt access for your school is currently paused. Please contact Praxxt to restore it."
              : "Praxxt access for your school is currently paused. Please contact your school's administrator."}
        </p>
        <div className="flex justify-center">
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
