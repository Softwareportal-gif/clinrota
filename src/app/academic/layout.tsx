import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { coordinatorProgrammes, getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { totalUnreadMessages } from "@/lib/messaging";
import { unreadNotificationCount } from "@/lib/notifications";
import { PortalShell, type PortalNavItem } from "@/components/portal-shell/portal-shell";
import { ProgrammeSwitch } from "@/components/programme-switch/programme-switch";

export const metadata: Metadata = { title: { template: "%s · Praxxt", default: "Praxxt" } };

export default async function AcademicLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("ACADEMIC_COORDINATOR");
  const profile = await getCoordinatorProfileByUserId(session.user.id);
  const [programmes, unread, unreadNotices] = await Promise.all([
    coordinatorProgrammes(profile),
    totalUnreadMessages(session.user.id),
    unreadNotificationCount(session.user.id),
  ]);
  const items: PortalNavItem[] = [
    { href: "/academic", label: "Eligibility letters", icon: "clipboard", exact: true },
    { href: "/academic/messages", label: "Messages", icon: "messages", badge: unread },
    { href: "/academic/notifications", label: "Notifications", icon: "bell", badge: unreadNotices },
    { href: "/academic/settings", label: "Signature & details", icon: "settings" },
    { href: "/help", label: "Help", icon: "help" },
  ];
  return (
    <PortalShell
      portalLabel="Academic coordinator"
      items={items}
      userName={session.user.name ?? ""}
      subLabel={profile.program.name}
      switcher={programmes.length > 1 ? <ProgrammeSwitch current={profile.programId} programmes={programmes} /> : undefined}
    >
      {children}
    </PortalShell>
  );
}
