import Link from "next/link";
import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { getStudentProfileByUserId } from "@/lib/student";
import { prisma } from "@/lib/prisma";
import { loggableRotationWhere } from "@/lib/rotation-status";
import { effectiveStatus, formatPeriod, STATUS_BADGE_CLASSES, STATUS_LABELS } from "@/lib/unit-evaluation";
import { ACCENT, BORDER, INK, TEXT_SECONDARY } from "../dashboard-sections/colors";

export const metadata: Metadata = { title: "Unit evaluations" };

export default async function UnitEvaluationsPage() {
  const session = await requireRole("STUDENT");
  const student = await getStudentProfileByUserId(session.user.id);

  const [requests, canRequest] = await Promise.all([
    prisma.unitEvaluationRequest.findMany({
      where: { studentId: student.id },
      include: { rotation: { include: { clinicalSite: { select: { name: true } } } } },
      orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }],
    }),
    prisma.rotation.count({ where: { studentId: student.id, ...loggableRotationWhere() } }),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold" style={{ color: INK }}>Unit evaluations</h1>
          <p className="mt-1 max-w-lg text-sm" style={{ color: TEXT_SECONDARY }}>
            At the end of each week or unit, ask the in-charge who supervised you to evaluate you and approve the cases you
            logged there. They get a link and don&apos;t need an account.
          </p>
        </div>
        {canRequest > 0 && (
          <Link
            href="/student/unit-evaluations/new"
            className="shrink-0 rounded-lg px-4 py-2 text-sm font-semibold text-white"
            style={{ background: ACCENT }}
          >
            Request an evaluation
          </Link>
        )}
      </div>

      {requests.length === 0 ? (
        <p className="text-sm" style={{ color: TEXT_SECONDARY }}>
          {canRequest > 0 ? "You haven't requested any unit evaluations yet." : "You have no active placement to request an evaluation for."}
        </p>
      ) : (
        <ul className="divide-y rounded-2xl bg-white" style={{ border: `1px solid ${BORDER}`, borderColor: BORDER }}>
          {requests.map((r) => {
            const status = effectiveStatus(r);
            return (
              <li key={r.id}>
                <Link href={`/student/unit-evaluations/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-gray-50">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" style={{ color: INK }}>
                      {r.unitName} · {formatPeriod(r.periodStart, r.periodEnd)}
                    </p>
                    <p className="truncate text-xs" style={{ color: TEXT_SECONDARY }}>
                      {r.rotation.clinicalSite.name} · {r.evaluatorName}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[status]}`}>
                    {STATUS_LABELS[status]}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
