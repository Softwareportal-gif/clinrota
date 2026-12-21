import { requireRole } from "@/lib/require-role";
import { PortalShell, type PortalNavItem } from "@/components/portal-shell/portal-shell";

const NAV_ITEMS: PortalNavItem[] = [
  { href: "/admin", label: "Schools", icon: "building", exact: true },
  { href: "/admin/schools/new", label: "New school", icon: "file" },
  { href: "/admin/billing", label: "Billing", icon: "list" },
  { href: "/admin/agencies", label: "Licensing councils", icon: "shield" },
  { href: "/admin/tickets", label: "Support tickets", icon: "ticket" },
  { href: "/admin/anatomy", label: "Anatomy plans", icon: "target" },
  { href: "/help", label: "Help", icon: "help" },
];

// Praxxt's own portal: every school on the platform, and the company's
// support and Anatomy tools.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("SUPER_ADMIN");
  return (
    <PortalShell portalLabel="Praxxt" items={NAV_ITEMS} userName={session.user.name ?? ""} subLabel="Praxxt team">
      {children}
    </PortalShell>
  );
}
