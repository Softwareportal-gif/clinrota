import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { PortalShell, type PortalNavItem } from "@/components/portal-shell/portal-shell";

export const metadata: Metadata = { title: { template: "%s · Praxxt", default: "Praxxt" } };

const NAV_ITEMS: PortalNavItem[] = [
  { href: "/academic", label: "Eligibility letters", icon: "clipboard", exact: true },
  { href: "/academic/settings", label: "Signature & details", icon: "settings" },
  { href: "/help", label: "Help", icon: "help" },
];

export default async function AcademicLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("ACADEMIC_COORDINATOR");
  const profile = await getCoordinatorProfileByUserId(session.user.id);
  return (
    <PortalShell portalLabel="Academic coordinator" items={NAV_ITEMS} userName={session.user.name ?? ""} subLabel={profile.program.name}>
      {children}
    </PortalShell>
  );
}
