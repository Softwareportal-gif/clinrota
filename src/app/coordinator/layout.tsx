import { requireRole } from "@/lib/require-role";
import { coordinatorProgrammes, getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { ProgrammeSwitch } from "@/components/programme-switch/programme-switch";
import { totalUnreadMessages } from "@/lib/messaging";
import { unreadNotificationCount } from "@/lib/notifications";
import { inboxLinks, PortalShell, type PortalNavItem, type PortalNavSection } from "@/components/portal-shell/portal-shell";
import type { Metadata } from "next";

export const metadata: Metadata = { title: { template: "%s · Praxxt", default: "Praxxt" } };

// Grouped by the job, not one long list. Pages without their own entry sit
// under the item they belong to (match): bulk placement under Placements,
// required documents and scoring under Settings.
function sections(issuesEligibility: boolean): PortalNavSection[] {
  return [
    { items: [{ href: "/coordinator", label: "Dashboard", icon: "home", exact: true }] },
    {
      label: "Students",
      items: [
        { href: "/coordinator/students", label: "Students", icon: "users" },
        { href: "/coordinator/cohorts", label: "Cohorts", icon: "layers" },
        { href: "/coordinator/compliance", label: "Compliance", icon: "shield" },
      ],
    },
    {
      label: "Placements",
      items: [
        { href: "/coordinator/preference-cycles", label: "Placement periods", icon: "calendar" },
        { href: "/coordinator/rotations", label: "Rotations", icon: "pin", match: ["/coordinator/placements"] },
        { href: "/coordinator/sites", label: "Clinical sites", icon: "building" },
      ],
    },
    {
      label: "Assessment",
      items: [
        { href: "/coordinator/criteria", label: "Evaluation criteria", icon: "list" },
        { href: "/coordinator/scoring-settings", label: "Clinical score", icon: "sliders" },
        { href: "/coordinator/competencies", label: "Competencies", icon: "target" },
        { href: "/coordinator/unit-evaluations", label: "Unit evaluations", icon: "inbox" },
        // Schools without a separate academic coordinator let a clinical
        // coordinator issue eligibility letters too.
        ...(issuesEligibility ? [{ href: "/coordinator/eligibility", label: "Eligibility letters", icon: "award" } as const] : []),
      ],
    },
  ];
}

const FOOTER: PortalNavItem[] = [
  {
    href: "/coordinator/settings",
    label: "Settings",
    icon: "settings",
    match: ["/coordinator/document-types", "/coordinator/letters"],
  },
  { href: "/help", label: "Help", icon: "help" },
];

export default async function CoordinatorLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("COORDINATOR");
  const [coordinatorProfile, unread, unreadNotices] = await Promise.all([
    getCoordinatorProfileByUserId(session.user.id),
    totalUnreadMessages(session.user.id),
    unreadNotificationCount(session.user.id),
  ]);
  const programmes = await coordinatorProgrammes(coordinatorProfile);
  return (
    <PortalShell
      portalLabel="Clinical coordinator"
      sections={sections(coordinatorProfile.issuesEligibility)}
      footer={FOOTER}
      inbox={inboxLinks("/coordinator", { messages: unread, notifications: unreadNotices })}
      userName={session.user.name ?? ""}
      subLabel={coordinatorProfile.program.name}
      switcher={programmes.length > 1 ? <ProgrammeSwitch current={coordinatorProfile.programId} programmes={programmes} /> : undefined}
    >
      {children}
    </PortalShell>
  );
}
