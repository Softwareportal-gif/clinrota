import type { Metadata } from "next";
import { requireAgency } from "@/lib/require-role";
import { regulatoryBody } from "@/lib/regulatory-bodies";
import { unreadNotificationCount } from "@/lib/notifications";
import { PortalShell, type PortalNavItem } from "@/components/portal-shell/portal-shell";

export const metadata: Metadata = { title: { template: "%s · Praxxt", default: "Praxxt" } };


// A licensing council's portal: the eligibility letters schools have
// issued to it.
export default async function AgencyLayout({ children }: { children: React.ReactNode }) {
  const { session, profile } = await requireAgency();
  const body = regulatoryBody(profile.regulatoryBody);
  const unreadNotices = await unreadNotificationCount(session.user.id);
  const NAV_ITEMS: PortalNavItem[] = [
    { href: "/agency", label: "Candidates", icon: "users", exact: true },
    { href: "/agency/sittings", label: "Examination sittings", icon: "calendar" },
    { href: "/agency/notifications", label: "Notifications", icon: "bell", badge: unreadNotices },
    { href: "/help", label: "Help", icon: "help" },
  ];
  return (
    <PortalShell portalLabel={body?.short ?? "Council"} items={NAV_ITEMS} userName={session.user.name ?? ""} subLabel={body?.name ?? profile.regulatoryBody}>
      {children}
    </PortalShell>
  );
}
