import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { PortalShell, type PortalNavItem } from "@/components/portal-shell/portal-shell";

const NAV_ITEMS: PortalNavItem[] = [
  { href: "/school", label: "Programmes", icon: "layers", exact: true },
  { href: "/school/programs/new", label: "New programme", icon: "file" },
  { href: "/school/billing", label: "Billing", icon: "list" },
  { href: "/help", label: "Help", icon: "help" },
];

export default async function SchoolLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("SCHOOL_ADMIN");
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: { institution: { select: { name: true } } },
  });
  return (
    <PortalShell portalLabel="School admin" items={NAV_ITEMS} userName={session.user.name ?? ""} subLabel={user.institution.name}>
      {children}
    </PortalShell>
  );
}
