import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { CriteriaPreview } from "@/components/criteria-preview";
import { parseRubric } from "@/lib/discipline-template";
import { formatDate } from "@/lib/format-date";
import { SwitchCriteriaForm, UploadCriteriaForm } from "./criteria-forms";

export const metadata: Metadata = { title: "Evaluation criteria" };

// What clinical supervisors grade this programme's students on, and the
// coordinator's way to replace it with their own assessment form.
export default async function CriteriaPage() {
  const session = await requireRole("COORDINATOR");
  const coordinator = await getCoordinatorProfileByUserId(session.user.id);
  const program = await prisma.program.findUniqueOrThrow({
    where: { id: coordinator.programId },
    include: { disciplineTemplate: true },
  });
  const current = program.disciplineTemplate;
  const [options, uploader] = await Promise.all([
    prisma.disciplineTemplate.findMany({
      where: { OR: [{ institutionId: null }, { institutionId: program.institutionId }] },
      select: { id: true, name: true, institutionId: true },
      orderBy: [{ institutionId: "asc" }, { name: "asc" }],
    }),
    current.createdById ? prisma.user.findUnique({ where: { id: current.createdById }, select: { name: true } }) : null,
  ]);
  const rubric = parseRubric(current.rubric);
  const itemCount = rubric.dimensions.reduce((n, d) => n + d.subDimensions.length, 0);
  // Uploaded criteria carry a long unique name; show the part people wrote.
  const displayName = (t: { name: string; institutionId: string | null }) => (t.institutionId ? t.name.split(" · ")[0] : t.name);

  return (
    <main className="pb-12">
      <DashboardHeader title="Evaluation criteria" />
      <div className="max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <p className="text-sm text-gray-600">
          Clinical supervisors grade {program.name} students on these criteria at the end of each placement. Evaluations already
          started or finished keep the criteria they were graded on.
        </p>

        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">In use</p>
              <h2 className="mt-0.5 text-base font-semibold text-gray-900">{displayName(current)}</h2>
              <p className="mt-0.5 text-sm text-gray-500">
                {current.institutionId
                  ? `Uploaded${uploader?.name ? ` by ${uploader.name}` : ""} on ${formatDate(current.createdAt)}${current.sourceFileName ? ` from ${current.sourceFileName}` : ""}`
                  : "Standard tool provided by Praxxt"}
                {" · "}
                {itemCount} item{itemCount === 1 ? "" : "s"} in {rubric.dimensions.length} section{rubric.dimensions.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <details className="mt-4">
            <summary className="text-sm font-medium text-blue-600 hover:underline">Show the criteria</summary>
            <div className="mt-4 border-t border-gray-100 pt-4">
              <CriteriaPreview rubric={rubric} />
            </div>
          </details>
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="text-base font-semibold text-gray-900">Use your own criteria</h2>
          <p className="mb-5 mt-1 text-sm text-gray-600">
            Upload your programme&apos;s assessment form. Praxxt reads the rating scale and every item graded, shows them to you to
            check, and supervisors use them from then on.
          </p>
          <UploadCriteriaForm />
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="text-base font-semibold text-gray-900">Switch criteria</h2>
          <p className="mb-4 mt-1 text-sm text-gray-600">Go back to a standard tool, or to criteria your school uploaded before.</p>
          <SwitchCriteriaForm
            currentId={current.id}
            options={options.map((o) => ({ id: o.id, label: o.institutionId ? `${displayName(o)} (uploaded)` : o.name }))}
          />
        </section>
      </div>
    </main>
  );
}
