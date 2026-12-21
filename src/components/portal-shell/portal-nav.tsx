"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PORTAL_ICONS, type PortalIconName } from "./portal-icons";

export type PortalNavItem = {
  href: string;
  label: string;
  icon: PortalIconName;
  // Only this exact path counts as active (a portal's home page, which
  // every other page's path also starts with).
  exact?: boolean;
  // Other sections this item stands for, e.g. Settings for the pages that
  // sit under it without a menu entry of their own.
  match?: string[];
  // A count shown next to the label, e.g. unread messages; hidden at 0.
  badge?: number;
};

export type PortalNavSection = { label?: string; items: PortalNavItem[] };

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

function isActive(pathname: string, item: PortalNavItem) {
  if (item.exact ? pathname === item.href : under(pathname, item.href)) return true;
  return (item.match ?? []).some((href) => under(pathname, href));
}

function Count({ value, tone }: { value: number; tone: "dark" | "light" }) {
  return (
    <span
      className={`ml-auto inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10.5px] font-semibold tabular-nums ${
        tone === "dark" ? "bg-white/15 text-white" : "bg-[#D63A74] text-white"
      }`}
    >
      {value > 99 ? "99+" : value}
      <span className="sr-only"> unread</span>
    </span>
  );
}

function SidebarLink({ item, pathname }: { item: PortalNavItem; pathname: string }) {
  const active = isActive(pathname, item);
  const Icon = PORTAL_ICONS[item.icon];
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`group flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13.5px] transition-colors ${
        active ? "bg-white/[0.09] font-medium text-white" : "text-[#C9C6E6] hover:bg-white/[0.05] hover:text-white"
      }`}
    >
      <Icon className={`h-[17px] w-[17px] shrink-0 ${active ? "text-[#B3A6FF]" : "text-[#8D89B8] group-hover:text-[#C9C6E6]"}`} />
      <span className="truncate">{item.label}</span>
      {!!item.badge && <Count value={item.badge} tone="dark" />}
    </Link>
  );
}

export function PortalSidebarNav({ sections, footer }: { sections: PortalNavSection[]; footer: PortalNavItem[] }) {
  const pathname = usePathname();
  return (
    <>
      <div className="flex flex-col gap-5">
        {sections.map((section, i) => (
          <div key={section.label ?? i}>
            {section.label && (
              <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#7E7AA8]">{section.label}</p>
            )}
            <ul className="flex flex-col gap-0.5">
              {section.items.map((item) => (
                <li key={item.href}>
                  <SidebarLink item={item} pathname={pathname} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {footer.length > 0 && (
        <ul className="mt-auto flex flex-col gap-0.5 border-t border-white/[0.08] pt-3">
          {footer.map((item) => (
            <li key={item.href}>
              <SidebarLink item={item} pathname={pathname} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// Phones and narrow tablets: the same links as a horizontally scrolling
// strip under the top bar, since a sidebar won't fit.
export function PortalMobileNav({ items }: { items: PortalNavItem[] }) {
  const pathname = usePathname();
  return (
    <ul className="flex gap-1.5 overflow-x-auto px-4 pb-3">
      {items.map((item) => {
        const active = isActive(pathname, item);
        return (
          <li key={item.href} className="shrink-0">
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] ${
                active ? "bg-white font-medium text-[#17153B]" : "bg-white/[0.08] text-[#DDDBF2]"
              }`}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// Messages and notifications, as icons with a count, in the top bar.
export function PortalInboxLinks({
  links,
  tone,
}: {
  links: { href: string; label: string; icon: PortalIconName; count?: number }[];
  tone: "onLight" | "onDark";
}) {
  const pathname = usePathname();
  return (
    <div className="flex items-center gap-1">
      {links.map((link) => {
        const Icon = PORTAL_ICONS[link.icon];
        const active = under(pathname, link.href);
        const label = link.count ? `${link.label}, ${link.count} unread` : link.label;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-label={label}
            title={link.label}
            aria-current={active ? "page" : undefined}
            className={`relative flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
              tone === "onLight"
                ? active
                  ? "bg-gray-100 text-gray-900"
                  : "text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                : "text-[#DDDBF2] hover:bg-white/10 hover:text-white"
            }`}
          >
            <Icon className="h-[19px] w-[19px]" />
            {!!link.count && (
              <span className="absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D63A74] px-1 text-[10px] font-semibold leading-none text-white">
                {link.count > 99 ? "99+" : link.count}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
