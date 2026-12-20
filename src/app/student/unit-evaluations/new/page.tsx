import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { getStudentProfileByUserId } from "@/lib/student";
import { prisma } from "@/lib/prisma";
import { loggableRotationWhere } from "@/lib/rotation-status";
import { toDateInputValue } from "@/lib/format-date";
import { wardOptions } from "@/lib/ward";
import { BackLink } from "@/components/back-link";
import { INK, TEXT_SECONDARY } from "../../dashboard-sections/colors";
import { RequestForm, type RotationOption } from "./request-form";

export const metadata: Metadata = { title: "Request a unit evaluation" };

const DAY = 24 * 60 * 60 * 1000;

export default async function NewUnitEvaluationPage({
  searchParams,
}: {
  searchParams: Promise<{ rotation?: string }>;
}) {
  const { rotation: preselected } = await searchParams;
  const session = await requireRole("STUDENT");
  const student = await getStudentProfileByUserId(session.user.id);

  const rotations = await prisma.rotation.findMany({
    where: { studentId: student.id, ...loggableRotationWhere() },
    include: { clinicalSite: { include: { departments: { select: { name: true } } } } },
    orderBy: { startDate: "desc" },
  });

  const loggedWards = await prisma.logEntry.findMany({
    where: { rotationId: { in: rotations.map((r) => r.id) }, wardName: { not: null } },
    select: { rotationId: true, wardName: true },
    distinct: ["rotationId", "wardName"],
  });

  const today = new Date();
  const options: RotationOption[] = rotations.map((r) => {
    const end = r.endDate < today ? r.endDate : today;
    const weekAgo = new Date(end.getTime() - 6 * DAY);
    const start = weekAgo > r.startDate ? weekAgo : r.startDate;
    return {
      id: r.id,
      label: r.clinicalSite.name,
      minDate: toDateInputValue(r.startDate),
      maxDate: toDateInputValue(r.endDate),
      defaultStart: toDateInputValue(start),
      defaultEnd: toDateInputValue(end),
      units: wardOptions([
        ...loggedWards.filter((w) => w.rotationId === r.id).map((w) => w.wardName ?? ""),
        ...r.clinicalSite.departments.map((d) => d.name),
      ]),
    };
  });

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <div>
        <BackLink href="/student/unit-evaluations" label="Unit evaluations" />
        <h1 className="mt-2 text-xl font-bold" style={{ color: INK }}>Request a unit evaluation</h1>
        <p className="mt-1 text-sm" style={{ color: TEXT_SECONDARY }}>
          The in-charge gets an email with a link. They approve the cases you logged on this unit during these days, then
          rate you. You can also show them a QR code to scan.
        </p>
      </div>
      {options.length === 0 ? (
        <p className="text-sm" style={{ color: TEXT_SECONDARY }}>You have no active placement to request an evaluation for.</p>
      ) : (
        <RequestForm rotations={options} initialRotationId={options.some((o) => o.id === preselected) ? preselected! : options[0].id} />
      )}
    </div>
  );
}
