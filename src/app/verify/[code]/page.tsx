import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { formatDateRange, formatDate } from "@/lib/format-date";
import { normalizeVerifyCode } from "@/lib/placement-letter";
import { CodeForm, VerifyShell } from "../shell";
import { EligibilityResult, findEligibilityLetter } from "./eligibility-result";

export const metadata: Metadata = {
  title: "Letter check · Praxxt",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// What a genuine letter says, so the reader can compare it with the paper
// in front of them. Placement letters leave student IDs out (names are
// enough to compare); eligibility letters show the ID the council needs.
export default async function VerifyCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const normalized = normalizeVerifyCode(decodeURIComponent(code));
  const eligibility = normalized ? await findEligibilityLetter(normalized) : null;
  if (eligibility) {
    return (
      <VerifyShell>
        <EligibilityResult letter={eligibility} />
      </VerifyShell>
    );
  }
  const letter = normalized
    ? await prisma.placementLetter.findUnique({
        where: { verifyCode: normalized },
        include: {
          program: { include: { institution: { select: { name: true } } } },
          clinicalSite: { select: { name: true, location: true } },
          supervisor: { include: { user: { select: { name: true } } } },
          students: {
            include: { rotation: { select: { status: true, student: { select: { user: { select: { name: true } } } } } } },
          },
        },
      })
    : null;

  if (!letter) {
    return (
      <VerifyShell>
        <section className="space-y-4 rounded-2xl border border-red-200 bg-white p-6">
          <h1 className="text-lg font-bold text-red-800">No letter found</h1>
          <p className="text-sm text-[#5E5C7A]">
            No letter was issued through Praxxt with the code {normalized ?? decodeURIComponent(code)}. Check the code and try
            again. If it still isn&apos;t found, the letter may not be genuine: contact the school.
          </p>
          <CodeForm />
        </section>
      </VerifyShell>
    );
  }

  const names = letter.students.map((s) => s.rotation.student.user.name).sort((a, b) => a.localeCompare(b));
  const cancelled = letter.students.filter((s) => s.rotation.status === "CANCELLED").map((s) => s.rotation.student.user.name);

  return (
    <VerifyShell>
      <section className="space-y-4 rounded-2xl border border-green-200 bg-white p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-green-700">Genuine letter</p>
          <h1 className="mt-1 text-lg font-bold text-[#17153B]">{letter.program.institution.name}</h1>
          <p className="text-sm text-[#5E5C7A]">Placement letter issued through Praxxt</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-[#8A88A3]">Reference</dt>
          <dd className="font-medium text-[#17153B]">{letter.reference}</dd>
          <dt className="text-[#8A88A3]">Code</dt>
          <dd className="font-mono text-[#17153B]">{letter.verifyCode}</dd>
          <dt className="text-[#8A88A3]">Issued</dt>
          <dd className="text-[#17153B]">
            {formatDate(letter.createdAt)} by {letter.signatoryName}, {letter.signatoryTitle}
          </dd>
          <dt className="text-[#8A88A3]">Programme</dt>
          <dd className="text-[#17153B]">{letter.program.name}</dd>
          <dt className="text-[#8A88A3]">Hospital</dt>
          <dd className="text-[#17153B]">
            {letter.clinicalSite.name}
            {letter.clinicalSite.location ? `, ${letter.clinicalSite.location}` : ""}
          </dd>
          <dt className="text-[#8A88A3]">Dates</dt>
          <dd className="text-[#17153B]">{formatDateRange(letter.startDate, letter.endDate)}</dd>
          <dt className="text-[#8A88A3]">Supervisor</dt>
          <dd className="text-[#17153B]">{letter.supervisor.user.name}</dd>
          <dt className="text-[#8A88A3]">Students</dt>
          <dd className="text-[#17153B]">
            <ul>
              {names.map((n) => (
                <li key={n}>
                  {n}
                  {cancelled.includes(n) && <span className="text-red-700"> (placement since cancelled)</span>}
                </li>
              ))}
            </ul>
          </dd>
        </dl>
        <p className="text-xs text-[#8A88A3]">If the letter in front of you differs from these details, contact the school.</p>
      </section>
    </VerifyShell>
  );
}
