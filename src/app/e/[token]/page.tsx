import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format-date";
import { formatPeriod, openRequestWhere, parseDraft } from "@/lib/unit-evaluation";
import { unitEvaluationToken } from "@/lib/unit-evaluation-token";
import { findRequestByToken, unitEntriesWhere } from "@/lib/unit-evaluation-server";
import { UnitEvaluationForm } from "./evaluation-form";

export const metadata: Metadata = {
  title: "Student evaluation · Praxxt",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#F8F7FF] px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-xl space-y-6">
        <p className="text-sm font-bold tracking-wide text-[#5A3BF0]">Praxxt</p>
        {children}
      </div>
    </main>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#ECEBF5] bg-white p-6">
      <h1 className="text-lg font-bold text-[#17153B]">{title}</h1>
      <div className="mt-2 space-y-2 text-sm text-[#5E5C7A]">{children}</div>
    </section>
  );
}

export default async function UnitEvaluationLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const request = await findRequestByToken(token);

  if (!request) {
    return (
      <Shell>
        <Notice title="This link isn't valid">
          <p>It may have been replaced by a newer link. Ask the student to send it again.</p>
        </Notice>
      </Shell>
    );
  }

  const status = request.status;
  const rotation = await prisma.rotation.findUniqueOrThrow({
    where: { id: request.rotationId },
    include: {
      clinicalSite: { select: { name: true } },
      program: { select: { name: true } },
      student: { include: { user: { select: { name: true } } } },
    },
  });
  const studentName = rotation.student.user.name;
  const period = formatPeriod(request.periodStart, request.periodEnd);

  if (status === "COMPLETED") {
    // Others waiting on the same evaluator, so they can do them in one sitting.
    const others = await prisma.unitEvaluationRequest.findMany({
      where: {
        evaluatorEmail: request.evaluatorEmail,
        ...openRequestWhere(),
        id: { not: request.id },
      },
      include: { student: { include: { user: { select: { name: true } } } } },
      orderBy: { createdAt: "asc" },
      take: 20,
    });
    return (
      <Shell>
        <Notice title="Evaluation submitted">
          <p>
            You evaluated {studentName} for {request.unitName} ({period}) on {formatDate(request.completedAt!)}. Thank you.
          </p>
          <p>This link can&apos;t be used again.</p>
        </Notice>
        {others.length > 0 && (
          <section className="rounded-2xl border border-[#ECEBF5] bg-white p-6">
            <h2 className="text-base font-bold text-[#17153B]">
              {others.length === 1 ? "Another student is" : `${others.length} other students are`} waiting for you
            </h2>
            <ul className="mt-3 divide-y divide-[#ECEBF5]">
              {others.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-semibold text-[#17153B]">{o.student.user.name}</p>
                    <p className="truncate text-xs text-[#5E5C7A]">
                      {o.unitName} · {formatPeriod(o.periodStart, o.periodEnd)}
                    </p>
                  </div>
                  <Link
                    href={`/e/${unitEvaluationToken(o)}`}
                    className="shrink-0 rounded-lg bg-[#5A3BF0] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Evaluate
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Shell>
    );
  }

  if (status !== "PENDING") {
    return (
      <Shell>
        <Notice title="This request was withdrawn">
          <p>There&apos;s nothing for you to do. Thank you.</p>
        </Notice>
      </Shell>
    );
  }

  const entries = await prisma.logEntry.findMany({
    where: { ...unitEntriesWhere(request), status: "SUBMITTED" },
    select: {
      id: true,
      caseTitle: true,
      occurredAt: true,
      subjective: true,
      objectiveFindings: true,
      assessment: true,
      plan: true,
    },
    orderBy: { occurredAt: "asc" },
  });

  return (
    <Shell>
      <section className="rounded-2xl border border-[#ECEBF5] bg-white p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#5E5C7A]">End-of-period evaluation</p>
        <h1 className="mt-1 text-xl font-bold text-[#17153B]">{studentName}</h1>
        <p className="mt-1 text-sm text-[#5E5C7A]">
          {rotation.program.name} student · {request.unitName}, {rotation.clinicalSite.name} · {period}
        </p>
        <p className="mt-3 text-sm text-[#5E5C7A]">
          Hi {request.evaluatorName}. {studentName} asked you to evaluate their time on your unit. It takes about 3 minutes and
          you don&apos;t need an account. Your answers save as you go: if you&apos;re called away, close this page and open
          the same link later to carry on where you stopped. You submit once, at the end.
        </p>
      </section>
      <UnitEvaluationForm
        token={token}
        studentName={studentName}
        unitName={request.unitName}
        defaultName={request.evaluatorName}
        requestId={request.id}
        savedDraft={parseDraft(request.draft)}
        savedAt={request.draftSavedAt?.toISOString() ?? null}
        entries={entries.map((e) => ({ ...e, occurredAt: formatDate(e.occurredAt) }))}
      />
    </Shell>
  );
}
