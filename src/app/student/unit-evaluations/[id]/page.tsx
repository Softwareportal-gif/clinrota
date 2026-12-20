import { notFound } from "next/navigation";
import type { Metadata } from "next";
import QRCode from "qrcode";
import { requireRole } from "@/lib/require-role";
import { getStudentProfileByUserId } from "@/lib/student";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format-date";
import { BackLink } from "@/components/back-link";
import { effectiveStatus, formatPeriod, LINK_VALID_DAYS, STATUS_BADGE_CLASSES, STATUS_LABELS } from "@/lib/unit-evaluation";
import { unitEvaluationUrl } from "@/lib/unit-evaluation-token";
import { unitEntriesWhere } from "@/lib/unit-evaluation-server";
import { BORDER, INK, TEXT_SECONDARY } from "../../dashboard-sections/colors";
import { ShareLink, RequestActions } from "./request-controls";

export const metadata: Metadata = { title: "Unit evaluation" };

export default async function UnitEvaluationRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sent?: string; emailFailed?: string }>;
}) {
  const [{ id }, flash] = await Promise.all([params, searchParams]);
  const session = await requireRole("STUDENT");
  const student = await getStudentProfileByUserId(session.user.id);

  const request = await prisma.unitEvaluationRequest.findFirst({
    where: { id, studentId: student.id },
    include: { rotation: { include: { clinicalSite: { select: { name: true } } } } },
  });
  if (!request) notFound();

  const status = effectiveStatus(request);
  const isOpen = status === "PENDING" || status === "EXPIRED";

  const [waitingCount, decidedCount] = await Promise.all([
    prisma.logEntry.count({ where: { ...unitEntriesWhere(request), status: "SUBMITTED" } }),
    prisma.supervisorReview.count({ where: { unitEvaluationRequestId: request.id } }),
  ]);

  let url: string | null = null;
  let qrSvg: string | null = null;
  if (status === "PENDING") {
    url = unitEvaluationUrl(request);
    qrSvg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  }

  const shareText = `Hello ${request.evaluatorName}, please evaluate my time on ${request.unitName} (${formatPeriod(
    request.periodStart,
    request.periodEnd
  )}). It takes about 3 minutes and needs no login: ${url}`;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <div>
        <BackLink href="/student/unit-evaluations" label="Unit evaluations" />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold" style={{ color: INK }}>{request.unitName}</h1>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[status]}`}>
            {STATUS_LABELS[status]}
          </span>
        </div>
        <p className="mt-1 text-sm" style={{ color: TEXT_SECONDARY }}>
          {request.rotation.clinicalSite.name} · {formatPeriod(request.periodStart, request.periodEnd)}
        </p>
      </div>

      {flash.sent && status === "PENDING" && (
        <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          Request emailed to {request.evaluatorEmail}.
        </p>
      )}
      {flash.emailFailed && status === "PENDING" && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          The email couldn&apos;t be sent. Show the QR code below to your in-charge, or share the link on WhatsApp.
        </p>
      )}

      <section className="rounded-2xl bg-white p-6 text-sm" style={{ border: `1px solid ${BORDER}` }}>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide" style={{ color: TEXT_SECONDARY }}>Evaluator</dt>
            <dd className="mt-0.5" style={{ color: INK }}>{request.evaluatorName}</dd>
            <dd className="text-xs" style={{ color: TEXT_SECONDARY }}>{request.evaluatorEmail}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide" style={{ color: TEXT_SECONDARY }}>Cases on this unit</dt>
            <dd className="mt-0.5" style={{ color: INK }}>
              {status === "COMPLETED"
                ? `${decidedCount} reviewed by the evaluator`
                : `${waitingCount} waiting for approval`}
            </dd>
            {status === "PENDING" && waitingCount === 0 && (
              <dd className="text-xs" style={{ color: TEXT_SECONDARY }}>
                Only submitted cases logged on &ldquo;{request.unitName}&rdquo; during these days are included.
              </dd>
            )}
          </div>
          {status === "COMPLETED" && request.completedAt && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide" style={{ color: TEXT_SECONDARY }}>Completed</dt>
              <dd className="mt-0.5" style={{ color: INK }}>
                {formatDate(request.completedAt)} by {request.evaluatorFullName}
                {request.evaluatorRank ? `, ${request.evaluatorRank}` : ""}
              </dd>
              <dd className="text-xs" style={{ color: TEXT_SECONDARY }}>
                Your supervisor and coordinator can see the evaluation.
              </dd>
            </div>
          )}
          {status === "PENDING" && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide" style={{ color: TEXT_SECONDARY }}>Link expires</dt>
              <dd className="mt-0.5" style={{ color: INK }}>{formatDate(request.expiresAt)}</dd>
            </div>
          )}
        </dl>
      </section>

      {status === "PENDING" && url && qrSvg && (
        <section className="flex flex-col items-center gap-4 rounded-2xl bg-white p-6 text-center" style={{ border: `1px solid ${BORDER}` }}>
          <h2 className="text-base font-bold" style={{ color: INK }}>Let your in-charge scan this</h2>
          <div
            className="h-56 w-56 [&>svg]:h-full [&>svg]:w-full"
            role="img"
            aria-label="QR code for the evaluation link"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <ShareLink url={url} whatsappHref={`https://wa.me/?text=${encodeURIComponent(shareText)}`} />
        </section>
      )}

      {status === "EXPIRED" && (
        <p className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm" style={{ color: TEXT_SECONDARY }}>
          The link expired before it was used. Resend it to give your in-charge another {LINK_VALID_DAYS} days.
        </p>
      )}

      {isOpen && (
        <RequestActions
          requestId={request.id}
          evaluatorName={request.evaluatorName}
          evaluatorEmail={request.evaluatorEmail}
        />
      )}
    </div>
  );
}
