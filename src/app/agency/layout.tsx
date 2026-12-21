import type { Metadata } from "next";
import { requireAgency } from "@/lib/require-role";
import { regulatoryBody } from "@/lib/regulatory-bodies";
import { PortalShell, type PortalNavItem } from "@/components/portal-shell/portal-shell";

export const metadata: Metadata = { title: { template: "%s · Praxxt", default: "Praxxt" } };

const NAV_ITEMS: PortalNavItem[] = [
  { href: "/agency", label: "Candidates", icon: "users", exact: true },
  { href: "/help", label: "Help", icon: "help" },
];

// A licensing council's portal: the eligibility letters schools have
// issued to it.
export default async function AgencyLayout({ children }: { children: React.ReactNode }) {
  const { session, profile } = await requireAgency();
  const body = regulatoryBody(profile.regulatoryBody);
  return (
    <PortalShell portalLabel={body?.short ?? "Council"} items={NAV_ITEMS} userName={session.user.name ?? ""} subLabel={body?.name ?? profile.regulatoryBody}>
      {children}
    </PortalShell>
  );
}
