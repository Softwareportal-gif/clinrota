import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { formatDateTime } from "@/lib/format-date";
import { REGULATORY_BODIES, regulatoryBody } from "@/lib/regulatory-bodies";
import { DashboardHeader } from "@/components/dashboard-header";
import { AddAgencyUserForm, AgencyUserButtons } from "./agency-forms";

export const metadata: Metadata = { title: "Licensing councils" };

const STATUS = { IMPORTED: "Not invited", INVITED: "Invited, not signed in yet", ACTIVE: "Signed in" } as const;

const ACTIVITY: Record<string, string> = {
  AGENCY_SEARCHED: "searched",
  AGENCY_VIEWED_LETTER: "opened a letter",
  AGENCY_DOWNLOADED_LETTER: "downloaded a letter",
  AGENCY_EXPORTED: "exported the candidate list",
};

export default async function AgenciesPage() {
  await requireRole("SUPER_ADMIN");
  const [users, letterCounts, activity] = await Promise.all([
    prisma.user.findMany({ where: { role: "AGENCY" }, include: { agencyProfile: true }, orderBy: { name: "asc" } }),
    prisma.eligibilityLetter.groupBy({ by: ["regulatoryBody"], where: { status: "ISSUED" }, _count: { _all: true } }),
    prisma.auditLog.findMany({
      where: { action: { in: Object.keys(ACTIVITY) } },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { actor: { select: { name: true, agencyProfile: { select: { regulatoryBody: true } } } } },
    }),
  ]);
  const issued = new Map(letterCounts.map((c) => [c.regulatoryBody, c._count._all]));

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Licensing councils" />
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <p className="max-w-2xl text-sm text-gray-600">
          Council staff see the eligibility letters schools issue to their council, across every school, and nothing else. Their searches,
          letters opened and exports are recorded below.
        </p>

        {REGULATORY_BODIES.map((b) => {
          const staff = users.filter((u) => u.agencyProfile?.regulatoryBody === b.code);
          return (
            <section key={b.code} className="rounded-xl border border-gray-200 bg-white p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold text-gray-900">{b.name}</h2>
                <span className="text-sm text-gray-500">{issued.get(b.code) ?? 0} letter{issued.get(b.code) === 1 ? "" : "s"} issued</span>
              </div>
              {staff.length === 0 ? (
                <p className="mt-2 text-sm text-gray-500">No accounts yet.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {staff.map((u) => (
                    <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <span className="font-medium text-gray-900">{u.name}</span>
                      {u.agencyProfile?.jobTitle && <span className="text-gray-600">{u.agencyProfile.jobTitle}</span>}
                      <span className="text-gray-500">{u.email}</span>
                      <span className={`text-xs ${u.isActive ? "text-gray-600" : "text-gray-400"}`}>{u.isActive ? STATUS[u.status] : "Deactivated"}</span>
                      <AgencyUserButtons userId={u.id} isActive={u.isActive} invited={u.status !== "ACTIVE"} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}

        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="mb-3 text-base font-semibold text-gray-900">Add a council account</h2>
          <AddAgencyUserForm councils={REGULATORY_BODIES.map((b) => ({ code: b.code, name: b.name }))} />
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="mb-3 text-base font-semibold text-gray-900">Recent council activity</h2>
          {activity.length === 0 ? (
            <p className="text-sm text-gray-500">Nothing yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {activity.map((a) => (
                <li key={a.id} className="text-gray-700">
                  <span className="text-gray-500">{formatDateTime(a.createdAt)}</span> · {a.actor.name}
                  {a.actor.agencyProfile ? ` (${regulatoryBody(a.actor.agencyProfile.regulatoryBody)?.short ?? a.actor.agencyProfile.regulatoryBody})` : ""}{" "}
                  {ACTIVITY[a.action]}
                  {a.action === "AGENCY_SEARCHED" && a.afterData && typeof a.afterData === "object" && "q" in a.afterData ? ` for "${String(a.afterData.q)}"` : ""}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
