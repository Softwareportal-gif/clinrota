import type { Metadata } from "next";
import { requireAgency } from "@/lib/require-role";
import { regulatoryBody } from "@/lib/regulatory-bodies";
import { unreadNotificationCount } from "@/lib/notifications";
import { inboxLinks, PortalShell, type PortalNavSection } from "@/components/portal-shell/portal-shell";

export const metadata: Metadata = { title: { template: "%s · Praxxt", default: "Praxxt" } };


// A licensing council's portal: the eligibility letters schools have
// issued to it.
export default async function AgencyLayout({ children }: { children: React.ReactNode }) {
  const { session, profile } = await requireAgency();
  const body = regulatoryBody(profile.regulatoryBody);
  const unreadNotices = await unreadNotificationCount(session.user.id);
  const sections: PortalNavSection[] = [
    {
      label: "Examinations",
      items: [
        { href: "/agency", label: "Candidates", icon: "users", exact: true, match: ["/agency/letters"] },
        { href: "/agency/sittings", label: "Examination sittings", icon: "calendar" },
      ],
    },
  ];
  return (
    <PortalShell
      portalLabel={body?.short ?? "Licensing council"}
      sections={sections}
      footer={[{ href: "/help", label: "Help", icon: "help" }]}
      inbox={inboxLinks("/agency", { notifications: unreadNotices })}
      userName={session.user.name ?? ""}
      subLabel={body?.name ?? profile.regulatoryBody}
    >
      {children}
    </PortalShell>
  );
}
