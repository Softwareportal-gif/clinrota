import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { PortalShell, type PortalNavSection } from "@/components/portal-shell/portal-shell";

const SECTIONS: PortalNavSection[] = [
  {
    label: "School",
    items: [
      { href: "/school", label: "Programmes", icon: "layers", exact: true, match: ["/school/programs"] },
      { href: "/school/billing", label: "Billing", icon: "wallet" },
    ],
  },
];

export default async function SchoolLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("SCHOOL_ADMIN");
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    select: { institution: { select: { name: true } } },
  });
  return (
    <PortalShell
      portalLabel="School administrator"
      sections={SECTIONS}
      footer={[{ href: "/help", label: "Help", icon: "help" }]} userName={session.user.name ?? ""} subLabel={user.institution.name}>
      {children}
    </PortalShell>
  );
}
