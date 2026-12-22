import { auth, signOut } from "@/auth";
import { loginPageForRole } from "@/lib/role-routes";

const STYLES = {
  // In a portal's top bar, beside the signed-in name.
  quiet: "rounded-md px-2.5 py-1.5 text-[13px] font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900",
  // In the dark top bar on phones.
  onDark: "rounded-md px-2.5 py-1.5 text-[13px] font-medium text-[#DDDBF2] hover:bg-white/10 hover:text-white",
  // On its own, e.g. a standalone page.
  outline: "rounded-md border border-gray-300 bg-white px-3.5 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50",
};

export function LogoutButton({ variant = "outline" }: { variant?: keyof typeof STYLES }) {
  return (
    <form
      action={async () => {
        "use server";
        // Back to the login page this account signs in on (admin, Anatomy or clinical).
        const session = await auth();
        await signOut({ redirectTo: loginPageForRole(session?.user?.role ?? session?.twoStepPending?.role) });
      }}
    >
      <button type="submit" className={STYLES[variant]}>
        Sign out
      </button>
    </form>
  );
}
