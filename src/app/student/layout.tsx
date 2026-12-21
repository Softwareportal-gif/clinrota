import { requireRole } from "@/lib/require-role";
import { getStudentProfileByUserId } from "@/lib/student";
import { totalUnreadMessages } from "@/lib/messaging";
import { unreadNotificationCount } from "@/lib/notifications";
import { SyncStatusIndicator } from "@/components/sync-status-indicator";
import { inboxLinks, PortalShell, type PortalNavSection } from "@/components/portal-shell/portal-shell";
import type { Metadata } from "next";

export const metadata: Metadata = { title: { template: "%s · Praxxt", default: "Praxxt" } };

// Choosing hospitals for a placement period lives under Placements, with the
// placements themselves, so there's one place to look.
const SECTIONS: PortalNavSection[] = [
  { items: [{ href: "/student", label: "Dashboard", icon: "grid", exact: true }] },
  {
    label: "Placements",
    items: [{ href: "/student/placements", label: "My placements", icon: "pin", match: ["/student/preferences", "/student/letters"] }],
  },
  {
    label: "Clinical record",
    items: [
      { href: "/student/log/new", label: "Log a case", icon: "clipboard" },
      { href: "/student/logbook", label: "Logbook", icon: "book" },
      { href: "/student/timesheets", label: "Timesheets", icon: "clock" },
      { href: "/student/unit-evaluations", label: "Unit evaluations", icon: "inbox" },
    ],
  },
  {
    label: "Profile",
    items: [
      { href: "/student/profile", label: "My profile", icon: "user" },
      { href: "/student/compliance", label: "Required documents", icon: "file" },
    ],
  },
];

// Same frame as the other portals (PortalShell), so on a phone the menu
// becomes a scrolling strip instead of a sidebar that crowds out the page.
export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("STUDENT");
  const [studentProfile, unreadMessages, unreadNotices] = await Promise.all([
    getStudentProfileByUserId(session.user.id),
    totalUnreadMessages(session.user.id),
    unreadNotificationCount(session.user.id),
  ]);
  const subLabel = studentProfile.cohort
    ? `${studentProfile.cohort.name} · ${studentProfile.cohort.academicYear}`
    : studentProfile.program.name;

  return (
    <PortalShell
      portalLabel="Student"
      sections={SECTIONS}
      footer={[{ href: "/help", label: "Help", icon: "help" }]}
      inbox={inboxLinks("/student", { messages: unreadMessages, notifications: unreadNotices })}
      userName={session.user.name ?? ""}
      subLabel={subLabel}
      topBarExtra={<SyncStatusIndicator userId={session.user.id} />}
    >
      <main className="flex min-w-0 flex-col gap-6 px-4 pb-14 pt-6 sm:px-8 sm:pt-8 lg:px-10">{children}</main>
    </PortalShell>
  );
}
