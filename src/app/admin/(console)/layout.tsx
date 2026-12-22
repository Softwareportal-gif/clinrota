import { requireRole } from "@/lib/require-role";
import { PortalShell, type PortalNavSection } from "@/components/portal-shell/portal-shell";

const SECTIONS: PortalNavSection[] = [
  {
    label: "Customers",
    items: [
      { href: "/admin", label: "Schools", icon: "building", exact: true, match: ["/admin/schools"] },
      { href: "/admin/agencies", label: "Licensing councils", icon: "shield" },
      { href: "/admin/anatomy", label: "Anatomy plans", icon: "target" },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/admin/billing", label: "Billing", icon: "wallet", match: ["/admin/invoices"] },
      { href: "/admin/tickets", label: "Support tickets", icon: "ticket" },
      { href: "/admin/admins", label: "Administrators", icon: "users" },
    ],
  },
];

// Praxxt's own portal: every school on the platform, and the company's
// support and Anatomy tools.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("SUPER_ADMIN");
  return (
    <PortalShell
      portalLabel="Praxxt administration"
      sections={SECTIONS}
      footer={[{ href: "/help", label: "Help", icon: "help" }]} userName={session.user.name ?? ""} subLabel="Praxxt team">
      {children}
    </PortalShell>
  );
}
