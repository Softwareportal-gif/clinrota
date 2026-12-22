import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { countryName } from "@/lib/countries";
import { SCHOOLS_ONLY, placeLine } from "@/lib/institutions";
import { formatDate } from "@/lib/format-date";
import { ResetTwoStepForm } from "@/components/two-step-reset/reset-two-step-form";

export const metadata: Metadata = { title: "Schools" };

// Praxxt's view of every school on the platform.
export default async function PraxxtSchoolsPage() {
  await requireRole("SUPER_ADMIN");

  const [schools, studentCounts, activeCounts, admins] = await Promise.all([
    prisma.institution.findMany({
      where: SCHOOLS_ONLY,
      include: { _count: { select: { programs: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.$queryRaw<{ institutionId: string; n: bigint }[]>`
      SELECT p."institutionId", COUNT(*)::bigint AS n
      FROM "StudentProfile" s JOIN "Program" p ON p.id = s."programId"
      GROUP BY p."institutionId"`,
    prisma.$queryRaw<{ institutionId: string; n: bigint }[]>`
      SELECT p."institutionId", COUNT(*)::bigint AS n
      FROM "StudentProfile" s JOIN "Program" p ON p.id = s."programId" JOIN "User" u ON u.id = s."userId"
      WHERE u.status = 'ACTIVE'
      GROUP BY p."institutionId"`,
    prisma.user.groupBy({ by: ["institutionId", "status"], where: { role: "SCHOOL_ADMIN", institutionId: SCHOOLS_ONLY.id }, _count: { _all: true } }),
  ]);
  const students = new Map(studentCounts.map((r) => [r.institutionId, Number(r.n)]));
  const signedIn = new Map(activeCounts.map((r) => [r.institutionId, Number(r.n)]));
  const adminSignedIn = new Set(admins.filter((a) => a.status === "ACTIVE").map((a) => a.institutionId));
  const hasAdmin = new Set(admins.map((a) => a.institutionId));

  const totalStudents = [...students.values()].reduce((a, b) => a + b, 0);
  const totalSignedIn = [...signedIn.values()].reduce((a, b) => a + b, 0);
  const activeSchools = schools.filter((s) => s.isActive).length;

  return (
    <main className="pb-12">
      <DashboardHeader title="Schools" />
      <div className="max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Schools", activeSchools],
            ["Programmes", schools.reduce((a, s) => a + s._count.programs, 0)],
            ["Students", totalStudents],
            ["Students signed in", totalSignedIn],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-gray-200 bg-white px-4 py-3">
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="text-2xl font-semibold text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-gray-900">All schools</h2>
          <Link href="/admin/schools/new" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            New school
          </Link>
        </div>

        {schools.length === 0 ? (
          <p className="text-sm text-gray-500">No schools yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {schools.map((s) => (
              <li key={s.id}>
                <Link href={`/admin/schools/${s.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900">{s.name}</p>
                    <p className="truncate text-xs text-gray-500">
                      {placeLine(s.location, countryName(s.country))} · joined {formatDate(s.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 text-xs">
                    {!s.isActive && <span className="rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-700">Suspended</span>}
                    {!hasAdmin.has(s.id) ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700">No administrator</span>
                    ) : (
                      !adminSignedIn.has(s.id) && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700">Admin not signed in</span>
                    )}
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700">
                      {s._count.programs} programme{s._count.programs === 1 ? "" : "s"}
                    </span>
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-blue-700">
                      {students.get(s.id) ?? 0} students · {signedIn.get(s.id) ?? 0} signed in
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <ResetTwoStepForm who="anyone on Praxxt, by their email" />
      </div>
    </main>
  );
}
