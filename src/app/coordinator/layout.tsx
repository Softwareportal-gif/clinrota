import { requireRole } from "@/lib/require-role";
import { coordinatorProgrammes, getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { ProgrammeSwitch } from "@/components/programme-switch/programme-switch";
import { totalUnreadMessages } from "@/lib/messaging";
import { unreadNotificationCount } from "@/lib/notifications";
import { PortalShell, type PortalNavItem } from "@/components/portal-shell/portal-shell";
import type { Metadata } from "next";

export const metadata: Metadata = { title: { template: "%s · Praxxt", default: "Praxxt" } };

const NAV_ITEMS: PortalNavItem[] = [
  { href: "/coordinator", label: "Dashboard", icon: "home", exact: true },
  { href: "/coordinator/students", label: "Students", icon: "users" },
  { href: "/coordinator/cohorts", label: "Cohorts", icon: "layers" },
  { href: "/coordinator/messages", label: "Messages", icon: "messages" },
  { href: "/coordinator/notifications", label: "Notifications", icon: "bell" },
  { href: "/coordinator/rotations", label: "Rotations", icon: "calendar" },
  { href: "/coordinator/placements", label: "Bulk placement", icon: "pin" },
  { href: "/coordinator/competencies", label: "Competencies", icon: "target" },
  { href: "/coordinator/unit-evaluations", label: "Unit evaluations", icon: "inbox" },
  { href: "/coordinator/compliance", label: "Compliance", icon: "shield" },
  { href: "/coordinator/document-types", label: "Required documents", icon: "file" },
  { href: "/coordinator/sites", label: "Clinical sites", icon: "building" },
  { href: "/coordinator/preference-cycles", label: "Clinical placement", icon: "list" },
  { href: "/coordinator/scoring-settings", label: "Scoring settings", icon: "sliders" },
  { href: "/coordinator/settings", label: "Settings & letters", icon: "settings" },
  { href: "/help", label: "Help", icon: "help" },
];

export default async function CoordinatorLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("COORDINATOR");
  const [coordinatorProfile, unread, unreadNotices] = await Promise.all([
    getCoordinatorProfileByUserId(session.user.id),
    totalUnreadMessages(session.user.id),
    unreadNotificationCount(session.user.id),
  ]);
  const withBadges = NAV_ITEMS.map((item) =>
    item.href === "/coordinator/messages"
      ? { ...item, badge: unread }
      : item.href === "/coordinator/notifications"
        ? { ...item, badge: unreadNotices }
        : item
  );
  // Schools without a separate academic coordinator let a clinical
  // coordinator issue eligibility letters too.
  const items = coordinatorProfile.issuesEligibility
    ? withBadges.flatMap((item) =>
        item.href === "/coordinator/preference-cycles"
          ? [item, { href: "/coordinator/eligibility", label: "Eligibility letters", icon: "clipboard" as const }]
          : [item]
      )
    : withBadges;
  const programmes = await coordinatorProgrammes(coordinatorProfile);
  return (
    <PortalShell
      portalLabel="Coordinator portal"
      items={items}
      userName={session.user.name ?? ""}
      subLabel={coordinatorProfile.program.name}
      switcher={programmes.length > 1 ? <ProgrammeSwitch current={coordinatorProfile.programId} programmes={programmes} /> : undefined}
    >
      {children}
    </PortalShell>
  );
}
