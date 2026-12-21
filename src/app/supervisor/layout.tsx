import { requireRole } from "@/lib/require-role";
import { getSupervisorProfileByUserId } from "@/lib/supervisor";
import { prisma } from "@/lib/prisma";
import { totalUnreadMessages } from "@/lib/messaging";
import { unreadNotificationCount } from "@/lib/notifications";
import { inboxLinks, PortalShell, type PortalNavSection } from "@/components/portal-shell/portal-shell";
import type { Metadata } from "next";

export const metadata: Metadata = { title: { template: "%s · Praxxt", default: "Praxxt" } };

export default async function SupervisorLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("SUPERVISOR");
  const supervisorProfile = await getSupervisorProfileByUserId(session.user.id);
  // Ward review only exists for supervisors cleared for ward supervision
  // at some site — the same check the dashboard uses for its button.
  const [isWardEligible, unread, unreadNotices] = await Promise.all([
    prisma.wardSupervisorEligibility.findFirst({ where: { supervisorProfileId: supervisorProfile.id } }),
    totalUnreadMessages(session.user.id),
    unreadNotificationCount(session.user.id),
  ]);

  const sections: PortalNavSection[] = [
    {
      label: "Review",
      items: [
        { href: "/supervisor", label: "Pending review", icon: "inbox", exact: true, match: ["/supervisor/evaluate", "/supervisor/review", "/supervisor/letters"] },
        ...(isWardEligible ? [{ href: "/supervisor/ward-review", label: "Ward review", icon: "clipboard" } as const] : []),
        { href: "/supervisor/timesheets", label: "Timesheets", icon: "clock" },
      ],
    },
  ];

  return (
    <PortalShell
      portalLabel="Clinical supervisor"
      sections={sections}
      footer={[{ href: "/help", label: "Help", icon: "help" }]}
      inbox={inboxLinks("/supervisor", { messages: unread, notifications: unreadNotices })}
      userName={session.user.name ?? ""}
      subLabel={supervisorProfile.professionalTitle ?? undefined}
    >
      {children}
    </PortalShell>
  );
}
