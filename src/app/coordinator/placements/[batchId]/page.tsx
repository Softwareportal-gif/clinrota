import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { formatDate, formatDateRange } from "@/lib/format-date";
import { getEffectiveDocStatus, isCompliant } from "@/lib/compliance-status";
import { getSiteContractStatus, isSiteContractIssue } from "@/lib/site-status";
import { sitePlaces } from "@/lib/placement-server";
import type { SkippedRow } from "../actions";
import { GroupCard, RemovedList, type ProposalRowData } from "./group-controls";

export const metadata: Metadata = { title: "Bulk placement" };

export default async function PlacementBatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ batchId: string }>;
  searchParams: Promise<{ posted?: string; emailFailed?: string; letters?: string; letterEmailFailed?: string }>;
}) {
  const { batchId } = await params;
  const flash = await searchParams;
  const justPosted = Number(flash.posted) || 0;
  const emailFailed = Number(flash.emailFailed) || 0;
  const justLettered = Number(flash.letters) || 0;
  const letterEmailFailed = Number(flash.letterEmailFailed) || 0;
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);

  const batch = await prisma.placementBatch.findFirst({
    where: { id: batchId, programId: coordinatorProfile.programId },
    include: {
      cohort: { select: { name: true } },
      proposals: {
        include: {
          student: { include: { user: { select: { name: true, email: true } }, cohort: { select: { name: true } } } },
          clinicalSite: { select: { id: true, name: true } },
          supervisor: { include: { user: { select: { name: true } } } },
        },
        orderBy: [{ drawOrder: "asc" }],
      },
    },
  });
  if (!batch) notFound();

  const institutionId = coordinatorProfile.program.institutionId;
  const [sites, supervisors, requiredTypes, docs] = await Promise.all([
    prisma.clinicalSite.findMany({ where: { institutionId }, orderBy: { name: "asc" } }),
    prisma.supervisorProfile.findMany({
      where: { user: { institutionId } },
      include: { user: { select: { name: true } } },
      orderBy: { user: { name: "asc" } },
    }),
    prisma.requiredDocumentType.findMany({ where: { programId: coordinatorProfile.programId, isActive: true } }),
    prisma.complianceDocument.findMany({ where: { studentId: { in: batch.proposals.map((p) => p.studentId) } } }),
  ]);
  const siteName = new Map(sites.map((s) => [s.id, s.name]));
  const docByKey = new Map(docs.map((d) => [`${d.studentId}:${d.requiredDocumentTypeId}`, d]));
  const missingDocs = (studentId: string) =>
    requiredTypes.filter((t) => !isCompliant(getEffectiveDocStatus(docByKey.get(`${studentId}:${t.id}`)))).map((t) => t.name);

  const proposed = batch.proposals.filter((p) => p.status === "PROPOSED");
  const posted = batch.proposals.filter((p) => p.status === "POSTED");
  const removed = batch.proposals.filter((p) => p.status === "REMOVED");
  const unplaced = proposed.filter((p) => !p.clinicalSiteId);
  const groupSiteIds = [...new Set(proposed.flatMap((p) => (p.clinicalSiteId ? [p.clinicalSiteId] : [])))].sort((a, b) =>
    siteName.get(a)!.localeCompare(siteName.get(b)!)
  );
  const places = await sitePlaces(sites.map((s) => s.id), batch.startDate, batch.endDate, batch.id);
  const proposedHere = (siteId: string) => proposed.filter((p) => p.clinicalSiteId === siteId).length;

  const toRow = (p: (typeof proposed)[number]): ProposalRowData => ({
    id: p.id,
    studentName: p.student.user.name,
    detail: [p.student.studentIdNumber, p.student.cohort?.name].filter(Boolean).join(" · "),
    choiceRank: p.choiceRank,
    choiceSource: p.choiceSource,
    choiceNames: p.choices.map((id) => siteName.get(id) ?? "Removed site"),
    choiceIds: p.choices,
    clinicalSiteId: p.clinicalSiteId,
    missingDocs: missingDocs(p.studentId),
  });

  const siteOptions = sites.map((s) => {
    const pl = places.get(s.id);
    const used = (pl?.taken ?? 0) + proposedHere(s.id);
    return { id: s.id, name: s.name, left: pl?.limit == null ? null : pl.limit - used };
  });
  const supervisorOptions = supervisors.map((s) => ({ id: s.id, name: s.user.name }));
  const skippedRows = (batch.skippedRows as SkippedRow[]) ?? [];
  const firstChoice = batch.proposals.filter((p) => p.status !== "REMOVED" && p.choiceRank === 1).length;
  const placedCount = proposed.length - unplaced.length + posted.length;

  const postedBySite = new Map<string, typeof posted>();
  for (const p of posted) {
    const key = p.clinicalSite?.name ?? "Removed site";
    postedBySite.set(key, [...(postedBySite.get(key) ?? []), p]);
  }
  // Letters for what has been posted, by hospital.
  const letters = await prisma.placementLetter.findMany({
    where: { students: { some: { rotationId: { in: posted.flatMap((p) => (p.rotationId ? [p.rotationId] : [])) } } } },
    include: { clinicalSite: { select: { name: true } }, _count: { select: { students: true } } },
    orderBy: { createdAt: "asc" },
  });

  return (
    <main className="pb-12">
      <DashboardHeader back={{ href: "/coordinator/placements", label: "Bulk placement" }} title="Check and post placements" />
      <div className="max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {justPosted > 0 && (
          <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
            Posted {justPosted} placement{justPosted === 1 ? "" : "s"}.{" "}
            {emailFailed > 0
              ? `${emailFailed} email${emailFailed === 1 ? "" : "s"} couldn't be sent; those students still see their placement in Praxxt.`
              : "The students have been emailed."}
            {justLettered > 0 && ` ${justLettered === 1 ? "A placement letter was" : `${justLettered} placement letters were`} made${letterEmailFailed > 0 ? "; the supervisor's copy couldn't be emailed, so download it below and send it" : "; the supervisor has been emailed their copy"}.`}
          </p>
        )}
        <section className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
          <p className="font-medium text-gray-900">
            {batch.fileName}
            {batch.cohort && <span className="font-normal text-gray-500"> · {batch.cohort.name}</span>}
          </p>
          <p className="mt-0.5 text-gray-500">
            {formatDateRange(batch.startDate, batch.endDate)} · uploaded {formatDate(batch.createdAt)}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Students", batch.proposals.length - removed.length],
              ["Got their 1st choice", firstChoice],
              ["Not placed yet", unplaced.length],
              ["Posted", posted.length],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md bg-gray-50 px-3 py-2">
                <dt className="text-xs text-gray-500">{label}</dt>
                <dd className="text-lg font-semibold text-gray-900">{value}</dd>
              </div>
            ))}
          </dl>
          {placedCount > 0 && proposed.length > 0 && (
            <p className="mt-3 text-gray-600">
              Check each hospital below, change anyone you need to, then press <b>Post all</b>. Students are emailed
              when their hospital is posted.
            </p>
          )}
          {skippedRows.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-amber-700 underline underline-offset-2">
                {skippedRows.filter((r) => r.kind === "skipped").length} row(s) skipped,{" "}
                {skippedRows.filter((r) => r.kind === "warning").length} hospital name(s) not recognised
              </summary>
              <ul className="mt-2 space-y-1 text-xs text-gray-600">
                {skippedRows.map((r, i) => (
                  <li key={i}>
                    {r.row !== null && <span className="text-gray-400">Row {r.row}: </span>}
                    <b>{r.value}</b> — {r.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        {unplaced.length > 0 && (
          <GroupCard
            batchId={batch.id}
            site={null}
            rows={unplaced.map(toRow)}
            siteOptions={siteOptions}
            supervisorOptions={supervisorOptions}
          />
        )}

        {groupSiteIds.map((siteId) => {
          const site = sites.find((s) => s.id === siteId)!;
          const rows = proposed.filter((p) => p.clinicalSiteId === siteId);
          const pl = places.get(siteId);
          const supervisorIds = [...new Set(rows.map((r) => r.supervisorId))];
          return (
            <GroupCard
              key={siteId}
              batchId={batch.id}
              site={{
                id: siteId,
                name: site.name,
                limit: pl?.limit ?? null,
                used: (pl?.taken ?? 0) + rows.length,
                contractIssue: isSiteContractIssue(getSiteContractStatus(site)),
                supervisorId: supervisorIds.length === 1 ? (supervisorIds[0] ?? "") : "",
              }}
              rows={rows.map(toRow)}
              siteOptions={siteOptions}
              supervisorOptions={supervisorOptions}
            />
          );
        })}

        {proposed.length === 0 && posted.length > 0 && (
          <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
            Everything in this batch has been posted.
          </p>
        )}

        {posted.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-semibold text-gray-900">Posted ({posted.length})</h2>
            {letters.length > 0 && (
              <div className="mb-3 rounded-lg border border-gray-200 bg-white p-3 text-sm">
                <p className="font-medium text-gray-900">Placement letters</p>
                <ul className="mt-1 space-y-1">
                  {letters.map((l) => (
                    <li key={l.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-gray-700">
                        {l.reference} · {l.clinicalSite.name} · {l._count.students} student{l._count.students === 1 ? "" : "s"}
                      </span>
                      <span className="flex gap-3">
                        <a href={`/coordinator/letters/${l.id}/pdf`} target="_blank" rel="noreferrer" className="font-medium text-indigo-600 hover:underline">
                          Hospital copy (PDF)
                        </a>
                        <a href={`/coordinator/letters/${l.id}/pdf?copy=supervisor`} target="_blank" rel="noreferrer" className="font-medium text-indigo-600 hover:underline">
                          Supervisor copy
                        </a>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="space-y-3">
              {[...postedBySite].map(([name, rows]) => (
                <div key={name} className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
                  <p className="font-medium text-gray-900">
                    {name} <span className="font-normal text-gray-500">· {rows.length}</span>
                  </p>
                  <p className="mt-1 text-gray-600">
                    {rows.map((r, i) => (
                      <span key={r.id}>
                        {i > 0 && ", "}
                        {r.rotationId ? (
                          <Link href={`/coordinator/rotations/${r.rotationId}`} className="hover:underline">
                            {r.student.user.name}
                          </Link>
                        ) : (
                          r.student.user.name
                        )}
                      </span>
                    ))}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {removed.length > 0 && (
          <RemovedList rows={removed.map((p) => ({ id: p.id, studentName: p.student.user.name }))} />
        )}
      </div>
    </main>
  );
}
