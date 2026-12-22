import { Wordmark } from "@/components/wordmark";
import Link from "next/link";
import { LogoutButton } from "@/components/logout-button";
import {
  PortalInboxLinks,
  PortalMobileNav,
  PortalSidebarNav,
  type PortalNavItem,
  type PortalNavSection,
} from "./portal-nav";
import type { PortalIconName } from "./portal-icons";

// "Dr. Kofi Mensah" → "K", not "D".
export function initialOf(name: string) {
  const firstName = name.trim().replace(/^(dr|mr|mrs|ms|miss|prof)\.?\s+/i, "");
  return firstName.charAt(0).toUpperCase() || "?";
}

export type PortalInboxLink = { href: string; label: string; icon: PortalIconName; count?: number };

// Builds the usual Messages / Notifications pair for a portal's top bar.
export function inboxLinks(home: string, counts: { messages?: number; notifications?: number }): PortalInboxLink[] {
  const links: PortalInboxLink[] = [];
  if (counts.messages !== undefined) links.push({ href: `${home}/messages`, label: "Messages", icon: "messages", count: counts.messages });
  if (counts.notifications !== undefined)
    links.push({ href: `${home}/notifications`, label: "Notifications", icon: "bell", count: counts.notifications });
  return links;
}

// The frame around every signed-in portal: a sidebar of grouped sections
// (collapsing to a scrolling strip on narrow screens), and a top bar with
// the inbox, who is signed in and Sign out. Pages render their own
// DashboardHeader (title and actions) inside.
export function PortalShell({
  portalLabel,
  sections,
  footer = [],
  inbox = [],
  userName,
  subLabel,
  switcher,
  topBarExtra,
  children,
}: {
  portalLabel: string;
  sections: PortalNavSection[];
  // Settings and Help, kept apart at the bottom of the sidebar.
  footer?: PortalNavItem[];
  inbox?: PortalInboxLink[];
  userName: string;
  subLabel?: string;
  // e.g. the programme switch for a coordinator of several programmes.
  switcher?: React.ReactNode;
  // e.g. the offline sync status, for roles that can work offline.
  topBarExtra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const mobileItems = [...sections.flatMap((s) => s.items), ...footer];
  return (
    <div className="flex min-h-screen w-full flex-col bg-[#F6F6F9] md:flex-row md:items-start">
      <nav
        aria-label={`${portalLabel} navigation`}
        className="sticky top-0 hidden h-screen w-[244px] shrink-0 flex-col overflow-y-auto bg-[#15132F] px-3 pb-4 pt-5 md:flex"
      >
        <div className="px-2.5 pb-5">
          <Wordmark size={22} tone="onDark" />
          <p className="mt-1.5 text-[11.5px] font-medium text-[#8D89B8]">{portalLabel}</p>
        </div>
        {switcher && <div className="px-1 pb-5">{switcher}</div>}
        <PortalSidebarNav sections={sections} footer={footer} />
      </nav>

      <div className="min-w-0 flex-1">
        {/* Top bar, wide screens */}
        <div className="sticky top-0 z-30 hidden h-14 items-center justify-end gap-3 border-b border-gray-200 bg-white/95 px-6 backdrop-blur md:flex">
          {topBarExtra}
          {inbox.length > 0 && <PortalInboxLinks links={inbox} tone="onLight" />}
          <div className="ml-1 flex items-center gap-2.5 border-l border-gray-200 pl-4">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECEAFE] text-[13px] font-semibold text-[#4B33C9]"
              aria-hidden="true"
            >
              {initialOf(userName)}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block max-w-[200px] truncate text-[13px] font-medium text-gray-900">{userName}</span>
              {subLabel && <span className="block max-w-[200px] truncate text-[11.5px] text-gray-500">{subLabel}</span>}
            </span>
            <Link href="/account/password" className="rounded-md px-2.5 py-1.5 text-[13px] font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900">
              Password
            </Link>
            <LogoutButton variant="quiet" />
          </div>
        </div>

        {/* Top bar and menu, phones */}
        <div className="bg-[#15132F] md:hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-2.5">
            <Wordmark size={20} tone="onDark" />
            <div className="flex items-center gap-1">
              {topBarExtra}
              {inbox.length > 0 && <PortalInboxLinks links={inbox} tone="onDark" />}
              <Link href="/account/password" className="rounded-md px-2.5 py-1.5 text-[13px] font-medium text-[#DDDBF2] hover:bg-white/10 hover:text-white">
                Password
              </Link>
              <LogoutButton variant="onDark" />
            </div>
          </div>
          {switcher && <div className="px-4 pb-2">{switcher}</div>}
          <PortalMobileNav items={mobileItems} />
        </div>

        {children}
      </div>
    </div>
  );
}

export type { PortalNavItem, PortalNavSection };
