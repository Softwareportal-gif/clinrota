import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format-date";
import { regulatoryBody } from "@/lib/regulatory-bodies";

export async function findEligibilityLetter(code: string) {
  return prisma.eligibilityLetter.findUnique({
    where: { verifyCode: code },
    include: {
      program: { include: { institution: { select: { name: true } } } },
      student: { select: { studentIdNumber: true, user: { select: { name: true } } } },
    },
  });
}

type Letter = NonNullable<Awaited<ReturnType<typeof findEligibilityLetter>>>;

const hours = (h: number) => (Number.isInteger(h) ? `${h}` : h.toFixed(1));
const plural = (n: number, word: string, show: (n: number) => string = String) => `${show(n)} ${word}${n === 1 ? "" : "s"}`;

// An eligibility letter's details, so the council can compare them with the
// letter in front of them. A revoked letter says so plainly.
export function EligibilityResult({ letter }: { letter: Letter }) {
  const revoked = letter.status === "REVOKED";
  const body = regulatoryBody(letter.regulatoryBody);
  const rows: [string, string][] = [
    ["Reference", letter.reference],
    ["Code", letter.verifyCode],
    ["Issued", `${formatDate(letter.createdAt)} by ${letter.signatoryName}, ${letter.signatoryTitle}`],
    ["Student", `${letter.student.user.name} (${letter.student.studentIdNumber})`],
    ["Programme", letter.program.name],
    ["Completed on", formatDate(letter.completedOn)],
    ["Examination", letter.examination],
    ["Council", body?.name ?? letter.regulatoryBody],
    [letter.priorPlacements + letter.priorHours + letter.priorCases > 0 ? "Clinical record on Praxxt" : "Clinical record", `${plural(letter.placements, "placement")} · ${plural(letter.clinicalHours, "hour", hours)} · ${plural(letter.approvedCases, "case")} approved`],
    ...(letter.priorPlacements + letter.priorHours + letter.priorCases > 0
      ? ([
          [
            "Before Praxxt (school record)",
            `${plural(letter.priorPlacements, "placement")} · ${plural(letter.priorHours, "hour", hours)} · ${plural(letter.priorCases, "case")}`,
          ],
        ] as [string, string][])
      : []),
  ];
  return (
    <section className={`space-y-4 rounded-2xl border bg-white p-6 ${revoked ? "border-red-200" : "border-green-200"}`}>
      <div>
        <p className={`text-xs font-semibold uppercase tracking-wide ${revoked ? "text-red-700" : "text-green-700"}`}>
          {revoked ? "Revoked eligibility letter" : "Genuine eligibility letter"}
        </p>
        <h1 className="mt-1 text-lg font-bold text-[#17153B]">{letter.program.institution.name}</h1>
        {revoked && (
          <p className="mt-1 text-sm text-red-700">
            The school revoked this letter on {formatDate(letter.revokedAt!)}. It no longer confirms the student&apos;s eligibility.
          </p>
        )}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-[#8A88A3]">{k}</dt>
            <dd className="text-[#17153B]">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-[#8A88A3]">If the letter in front of you differs from these details, contact the school.</p>
    </section>
  );
}
