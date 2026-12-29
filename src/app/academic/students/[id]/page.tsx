import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format-date";
import { hoursText } from "@/lib/eligibility";
import { DashboardHeader } from "@/components/dashboard-header";
import { EligibilityRecord } from "@/components/eligibility/eligibility-record";
import { scoreSummary } from "@/lib/score-display";

export const metadata: Metadata = { title: "Student record" };

// The academic coordinator's view of one student: their placements with
// approved hours, cases and evaluations, and their eligibility record.
export default async function AcademicStudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireRole("ACADEMIC_COORDINATOR");
  const profile = await getCoordinatorProfileByUserId(session.user.id);
  const student = await prisma.studentProfile.findFirst({
    where: { id, programId: profile.programId },
    include: {
      user: { select: { name: true, email: true } },
      cohort: { select: { name: true, academicYear: true } },
      rotations: {
        where: { status: { not: "CANCELLED" } },
        orderBy: { startDate: "asc" },
        include: {
          clinicalSite: { select: { name: true } },
          supervisor: { include: { user: { select: { name: true } } } },
          competencyEvaluations: { where: { status: "SUBMITTED" }, select: { id: true } },
          rotationScore: true,
        },
      },
    },
  });
  if (!student) notFound();
  const rotationIds = student.rotations.map((r) => r.id);
  const [hours, cases] = await Promise.all([
    prisma.timesheetEntry.groupBy({ by: ["rotationId"], where: { rotationId: { in: rotationIds }, status: "APPROVED" }, _sum: { hours: true } }),
    prisma.logEntry.groupBy({ by: ["rotationId"], where: { rotationId: { in: rotationIds }, status: "APPROVED" }, _count: { _all: true } }),
  ]);
  const hoursBy = new Map(hours.map((h) => [h.rotationId, h._sum.hours ?? 0]));
  const casesBy = new Map(cases.map((c) => [c.rotationId, c._count._all]));

  return (
    <main className="pb-12">
      <DashboardHeader back={{ href: "/academic", label: "Eligibility letters" }} title={student.user.name} />
      <div className="max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <dl className="grid gap-3 rounded-xl border border-gray-200 bg-white p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-gray-400">Student ID</dt>
            <dd className="text-gray-900">{student.studentIdNumber}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-400">Level</dt>
            <dd className="text-gray-900">{student.cohort ? `${student.cohort.name} · ${student.cohort.academicYear}` : "Not in a level"}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-400">Email</dt>
            <dd className="truncate text-gray-900">{student.user.email}</dd>
          </div>
        </dl>

        <EligibilityRecord studentId={student.id} editable pdfBase="/academic/letters" />

        <section className="rounded-xl border border-gray-200 bg-white">
          <h2 className="border-b border-gray-100 px-4 py-3 text-base font-semibold text-gray-900">Clinical placements</h2>
          {student.rotations.length === 0 ? (
            <p className="px-4 py-4 text-sm text-gray-500">No placements on Praxxt yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-4 py-2">Site</th>
                    <th className="px-4 py-2">Dates</th>
                    <th className="px-4 py-2">Supervisor</th>
                    <th className="px-4 py-2">Hours</th>
                    <th className="px-4 py-2">Cases</th>
                    <th className="px-4 py-2">Evaluation</th>
                    <th className="px-4 py-2">Clinical score</th>
                    <th className="px-4 py-2"><span className="sr-only">Print</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {student.rotations.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2 text-gray-900">{r.clinicalSite.name}</td>
                      <td className="px-4 py-2 text-gray-700">
                        {formatDate(r.startDate)} – {formatDate(r.endDate)}
                      </td>
                      <td className="px-4 py-2 text-gray-700">{r.supervisor.user.name}</td>
                      <td className="px-4 py-2 text-gray-700">{hoursText(hoursBy.get(r.id) ?? 0)}</td>
                      <td className="px-4 py-2 text-gray-700">{casesBy.get(r.id) ?? 0}</td>
                      <td className="px-4 py-2 text-gray-700">{r.competencyEvaluations.length > 0 ? "Submitted" : "Not yet"}</td>
                      <td className="px-4 py-2 text-gray-700">{r.rotationScore ? scoreSummary(r.rotationScore) : "Not yet"}</td>
                      <td className="px-4 py-2 text-right">
                        <a
                          href={`/academic/clinical-record/${r.id}`}
                          target="_blank"
                          rel="noopener"
                          className="whitespace-nowrap rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          Print clinical record
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
