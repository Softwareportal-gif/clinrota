import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { DashboardHeader } from "@/components/dashboard-header";
import { formatDate } from "@/lib/format-date";
import { AddAdminForm } from "./add-admin-form";

export const metadata: Metadata = { title: "Administrators" };

export default async function AdminsPage() {
  const session = await requireRole("SUPER_ADMIN");
  const admins = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN" },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, isActive: true, createdAt: true, twoStepEnabledAt: true },
  });

  return (
    <main className="pb-12">
      <DashboardHeader title="Administrators" />
      <div className="max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <p className="text-sm text-gray-600">
          Everyone here can run the whole console. Keep at least two, so a lost phone never locks Praxxt out: each
          can reset the other&apos;s two-step sign-in on the Schools page.
        </p>
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
          {admins.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <span>
                <span className="font-medium text-gray-900">{a.name}</span>
                {a.id === session.user.id && <span className="text-gray-500"> (you)</span>}
                <span className="block text-gray-500">{a.email}</span>
              </span>
              <span className="text-xs text-gray-500">
                Added {formatDate(a.createdAt)} · {a.twoStepEnabledAt ? "Two-step on" : "Two-step not set up yet"}
                {!a.isActive && " · Turned off"}
              </span>
            </li>
          ))}
        </ul>
        <AddAdminForm />
      </div>
    </main>
  );
}
