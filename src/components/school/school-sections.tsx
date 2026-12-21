import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { coordinatesAny } from "@/lib/coordinator";
import { REGULATORY_BODIES } from "@/lib/regulatory-bodies";
import {
  AddAcademicCoordinatorForm,
  AddCoordinatorForm,
  AddSchoolAdminForm,
  CoordinatorAccessButtons,
  IssuesEligibilityToggle,
  ProgrammeCouncilSelect,
  ProgrammeTotalsForm,
  ResendInvitationButton,
} from "./person-forms";

const STATUS_LABEL = { IMPORTED: "Not invited", INVITED: "Invited, not signed in yet", ACTIVE: "Signed in" } as const;
const STATUS_TONE = { IMPORTED: "text-red-600", INVITED: "text-amber-700", ACTIVE: "text-green-700" } as const;

function PersonLine({
  person,
  extra,
}: {
  person: { id: string; name: string; email: string; status: keyof typeof STATUS_LABEL; isActive: boolean };
  extra?: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="font-medium text-gray-900">{person.name}</span>
      <span className="text-gray-500">{person.email}</span>
      <span className={`text-xs ${person.isActive ? STATUS_TONE[person.status] : "text-gray-400"}`}>
        {person.isActive ? STATUS_LABEL[person.status] : "Deactivated"}
      </span>
      {person.isActive && person.status !== "ACTIVE" && <ResendInvitationButton userId={person.id} />}
      {extra}
    </li>
  );
}

// A school's programmes, each with its clinical coordinators and student
// numbers.
export async function ProgrammesSection({ schoolId, newProgramHref }: { schoolId: string; newProgramHref: string }) {
  const programs = await prisma.program.findMany({
    where: { institutionId: schoolId },
    include: {
      disciplineTemplate: { select: { name: true } },
    },
    orderBy: { name: "asc" },
  });
  // A coordinator can work in several programmes; each is listed under
  // every programme they coordinate.
  const coordinators = await prisma.coordinatorProfile.findMany({
    where: coordinatesAny(programs.map((p) => p.id)),
    include: {
      user: { select: { id: true, name: true, email: true, status: true, isActive: true, role: true } },
      programmes: { select: { programId: true } },
    },
    orderBy: { user: { name: "asc" } },
  });
  const programmesOf = (c: (typeof coordinators)[number]) => new Set([c.programId, ...c.programmes.map((a) => a.programId)]);
  const councils = REGULATORY_BODIES.map((b) => ({ code: b.code, name: b.name }));
  const counts = await prisma.studentProfile.groupBy({
    by: ["programId"],
    where: { program: { institutionId: schoolId } },
    _count: { _all: true },
  });
  const signedUp = await prisma.studentProfile.groupBy({
    by: ["programId"],
    where: { program: { institutionId: schoolId }, user: { status: "ACTIVE" } },
    _count: { _all: true },
  });
  const total = new Map(counts.map((c) => [c.programId, c._count._all]));
  type P = (typeof programs)[number];
  const inProgramme = (p: P) => coordinators.filter((c) => programmesOf(c).has(p.id));
  const clinical = (p: P) => inProgramme(p).filter((c) => c.user.role === "COORDINATOR");
  const academic = (p: P) => inProgramme(p).filter((c) => c.user.role === "ACADEMIC_COORDINATOR");
  const access = (c: (typeof coordinators)[number], p: P) => (
    <CoordinatorAccessButtons
      coordinatorProfileId={c.id}
      programId={p.id}
      isActive={c.user.isActive}
      otherProgrammes={programmesOf(c).size - 1}
      name={c.user.name}
    />
  );
  const active = new Map(signedUp.map((c) => [c.programId, c._count._all]));

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-gray-900">Programmes</h2>
        <Link href={newProgramHref} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          + New programme
        </Link>
      </div>
      {programs.length === 0 ? (
        <p className="rounded-md border border-dashed border-gray-300 bg-white px-4 py-6 text-center text-sm text-gray-500">
          No programmes yet. Add one (for example Nursing or Midwifery), then add its clinical coordinator.
        </p>
      ) : (
        <ul className="divide-y divide-gray-200 rounded-md border border-gray-200 bg-white">
          {programs.map((p) => (
            <li key={p.id} className="px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold text-gray-900">
                  {p.name}
                  {p.degreeLevel ? <span className="font-normal text-gray-500"> · {p.degreeLevel}</span> : null}
                </p>
                <p className="text-xs text-gray-500">
                  {total.get(p.id) ?? 0} student{(total.get(p.id) ?? 0) === 1 ? "" : "s"} · {active.get(p.id) ?? 0} signed in
                </p>
              </div>
              <p className="text-xs text-gray-500">Discipline template: {p.disciplineTemplate.name}</p>
              <ProgrammeCouncilSelect programId={p.id} value={p.regulatoryBody} councils={councils} />
              <ProgrammeTotalsForm programId={p.id} hours={p.totalMinHours} cases={p.totalMinCases} />
              <p className="mt-2 text-xs font-medium uppercase tracking-wide text-gray-400">Clinical coordinators</p>
              {clinical(p).length === 0 ? (
                <p className="text-sm text-amber-700">None yet — add one so they can bring in the students.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {clinical(p).map((c) => (
                    <PersonLine
                      key={c.id}
                      person={c.user}
                      extra={
                        <>
                          {c.user.isActive && <IssuesEligibilityToggle coordinatorProfileId={c.id} allowed={c.issuesEligibility} />}
                          {access(c, p)}
                        </>
                      }
                    />
                  ))}
                </ul>
              )}
              <AddCoordinatorForm programId={p.id} />
              <p className="mt-3 text-xs font-medium uppercase tracking-wide text-gray-400">Academic coordinator</p>
              {academic(p).length === 0 ? (
                <p className="text-sm text-gray-500">
                  None. The academic coordinator issues students&apos; eligibility letters for the council.
                  {clinical(p).some((c) => c.issuesEligibility) ? " A clinical coordinator issues them for now." : ""}
                </p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {academic(p).map((c) => (
                    <PersonLine key={c.id} person={c.user} extra={access(c, p)} />
                  ))}
                </ul>
              )}
              <AddAcademicCoordinatorForm programId={p.id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export async function AdministratorsSection({ schoolId, institutionId }: { schoolId: string; institutionId: string | null }) {
  const admins = await prisma.user.findMany({
    where: { institutionId: schoolId, role: "SCHOOL_ADMIN" },
    select: { id: true, name: true, email: true, status: true, isActive: true },
    orderBy: { name: "asc" },
  });
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold text-gray-900">School administrators</h2>
      <div className="rounded-md border border-gray-200 bg-white px-4 py-3">
        {admins.length === 0 ? (
          <p className="text-sm text-amber-700">No administrator yet.</p>
        ) : (
          <ul className="space-y-1">
            {admins.map((a) => (
              <PersonLine key={a.id} person={a} />
            ))}
          </ul>
        )}
        <AddSchoolAdminForm institutionId={institutionId} />
      </div>
    </section>
  );
}
