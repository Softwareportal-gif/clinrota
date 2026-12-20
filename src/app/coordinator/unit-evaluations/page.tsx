import Link from "next/link";
import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { UnitEvaluationCard } from "@/components/unit-evaluation-summary";
import { effectiveStatus, formatPeriod, STATUS_BADGE_CLASSES, STATUS_LABELS } from "@/lib/unit-evaluation";
import { EvaluationControls } from "./evaluation-controls";

export const metadata: Metadata = { title: "Unit evaluations" };

export default async function CoordinatorUnitEvaluationsPage({
  searchParams,
}: {
  searchParams: Promise<{ student?: string }>;
}) {
  const { student: studentId } = await searchParams;
  const session = await requireRole("COORDINATOR");
  const coordinator = await getCoordinatorProfileByUserId(session.user.id);

  const requests = await prisma.unitEvaluationRequest.findMany({
    where: { rotation: { programId: coordinator.programId }, ...(studentId && { studentId }) },
    include: {
      student: { include: { user: { select: { name: true } } } },
      rotation: { include: { clinicalSite: { select: { name: true } } } },
    },
    orderBy: [{ completedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: 300,
  });

  const toCheck = requests.filter((r) => r.status === "COMPLETED" && r.flags.length > 0 && !r.flagsCheckedAt);
  const completed = requests.filter((r) => r.status === "COMPLETED" && !toCheck.includes(r));
  const others = requests.filter((r) => r.status !== "COMPLETED");
  const filteredName = studentId ? requests[0]?.student.user.name : null;

  const studentLine = (r: (typeof requests)[number]) => (
    <p className="mb-1.5 text-xs text-gray-500">
      <Link href={`/coordinator/students/${r.studentId}`} className="font-medium text-blue-600 hover:underline">
        {r.student.user.name}
      </Link>{" "}
      · {r.rotation.clinicalSite.name}
    </p>
  );

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Unit evaluations" />
      <div className="mx-auto max-w-4xl space-y-8 px-6 py-8">
        <p className="text-sm text-gray-600">
          Students ask the in-charge of each unit they work on for an end-of-period evaluation. The in-charge uses a one-time
          link without an account, approves the cases logged on their unit, and rates the student. Evaluations with a
          warning sign are listed first so you can check them.
          {filteredName && (
            <>
              {" "}
              Showing {filteredName} only.{" "}
              <Link href="/coordinator/unit-evaluations" className="font-medium text-blue-600 hover:underline">
                Show everyone
              </Link>
            </>
          )}
        </p>

        {toCheck.length > 0 && (
          <section>
            <h2 className="mb-3 text-sm font-semibold text-gray-900">To check ({toCheck.length})</h2>
            <div className="space-y-4">
              {toCheck.map((r) => (
                <div key={r.id}>
                  {studentLine(r)}
                  <UnitEvaluationCard item={r} detailed />
                  <div className="mt-2">
                    <EvaluationControls id={r.id} hasOpenFlags />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Completed ({completed.length})</h2>
          {completed.length === 0 ? (
            <p className="text-sm text-gray-500">No completed unit evaluations yet.</p>
          ) : (
            <div className="space-y-4">
              {completed.map((r) => (
                <div key={r.id}>
                  {studentLine(r)}
                  <UnitEvaluationCard item={r} detailed />
                  <div className="mt-2">
                    <EvaluationControls id={r.id} hasOpenFlags={false} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {others.length > 0 && (
          <section>
            <h2 className="mb-3 text-sm font-semibold text-gray-900">Waiting, withdrawn or voided ({others.length})</h2>
            <ul className="divide-y divide-gray-100 rounded-md border border-gray-200 bg-white">
              {others.map((r) => {
                const status = effectiveStatus(r);
                return (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate text-gray-900">
                        {r.student.user.name} · {r.unitName} · {formatPeriod(r.periodStart, r.periodEnd)}
                      </p>
                      <p className="truncate text-xs text-gray-500">
                        {r.evaluatorName} ({r.evaluatorEmail}) · {r.rotation.clinicalSite.name}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[status]}`}>
                      {STATUS_LABELS[status]}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
