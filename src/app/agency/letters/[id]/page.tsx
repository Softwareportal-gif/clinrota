import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";
import { formatDate } from "@/lib/format-date";
import { DashboardHeader } from "@/components/dashboard-header";

export const metadata: Metadata = { title: "Eligibility letter" };

const hours = (h: number) => (Number.isInteger(h) ? `${h}` : h.toFixed(1));

export default async function AgencyLetterPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, profile } = await requireAgency();
  const { id } = await params;
  const letter = await prisma.eligibilityLetter.findFirst({
    where: { id, regulatoryBody: profile.regulatoryBody, program: { institution: { isActive: true } } },
    include: {
      program: { select: { name: true, institution: { select: { name: true, contactEmail: true, contactPhone: true } } } },
      student: { select: { studentIdNumber: true, user: { select: { name: true } } } },
    },
  });
  if (!letter) notFound();
  await logAudit({ actorId: session.user.id, action: "AGENCY_VIEWED_LETTER", entityType: "EligibilityLetter", entityId: letter.id });

  const revoked = letter.status === "REVOKED";
  const school = letter.program.institution;
  const rows: [string, string][] = [
    ["Candidate", letter.student.user.name],
    ["Student ID", letter.student.studentIdNumber],
    ["School", school.name],
    ["Programme", letter.program.name],
    ["Completed on", formatDate(letter.completedOn)],
    ["Examination", letter.examination],
    ["Clinical placements", String(letter.placements)],
    ["Approved clinical hours", hours(letter.clinicalHours)],
    ["Approved clinical cases", String(letter.approvedCases)],
    ["Reference", letter.reference],
    ["Verification code", letter.verifyCode],
    ["Issued", `${formatDate(letter.createdAt)} by ${letter.signatoryName}, ${letter.signatoryTitle}`],
    ["School contact", [letter.signatoryEmail, letter.signatoryPhone, school.contactPhone].filter(Boolean).join(" · ")],
  ];

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title={letter.student.user.name} back={{ href: "/agency", label: "Candidates" }} />
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        {revoked && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="font-medium">The school revoked this letter on {formatDate(letter.revokedAt!)}.</p>
            <p className="mt-1">It no longer confirms the candidate&apos;s eligibility. Contact the school for details.</p>
          </div>
        )}
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-gray-500">{k}</dt>
                <dd className="text-gray-900">{v}</dd>
              </div>
            ))}
          </dl>
          <a
            href={`/agency/letters/${letter.id}/pdf`}
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-block rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Open the letter (PDF)
          </a>
        </section>
      </div>
    </main>
  );
}
