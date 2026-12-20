import { requireRole } from "@/lib/require-role";
import { getStudentProfileByUserId } from "@/lib/student";
import { prisma } from "@/lib/prisma";
import { TimesheetForm } from "./timesheet-form";
import { TimesheetList } from "./timesheet-list";
import { INK, TEXT_SECONDARY } from "../dashboard-sections/colors";
import { loggableRotationWhere } from "@/lib/rotation-status";
import { toDateInputValue } from "@/lib/format-date";
import { NoActivePlacement } from "../no-active-placement";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Timesheets" };

export default async function StudentTimesheetsPage({ searchParams }: { searchParams: Promise<{ rotation?: string }> }) {
  const { rotation: requestedRotationId } = await searchParams;
  const session = await requireRole("STUDENT");
  const studentProfile = await getStudentProfileByUserId(session.user.id);

  const [rotations, entries] = await Promise.all([
    prisma.rotation.findMany({
      where: { studentId: studentProfile.id, ...loggableRotationWhere() },
      include: { clinicalSite: { select: { name: true } } },
      orderBy: { startDate: "desc" },
    }),
    prisma.timesheetEntry.findMany({
      where: { studentId: studentProfile.id },
      include: { rotation: { include: { clinicalSite: { select: { name: true } } } } },
      orderBy: { shiftDate: "desc" },
    }),
  ]);

  const options = rotations.map((r) => ({
    id: r.id,
    label: r.clinicalSite.name,
    minDate: toDateInputValue(r.startDate),
    maxDate: toDateInputValue(r.endDate),
  }));

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold" style={{ color: INK }}>Timesheets</h1>
        <p className="mt-1 text-sm" style={{ color: TEXT_SECONDARY }}>
          Log the hours you worked on each shift. Your clinical supervisor approves them, and approved hours count toward
          your placement.
        </p>
      </div>
      {options.length === 0 ? (
        <NoActivePlacement studentId={studentProfile.id} what="hours" />
      ) : (
        <TimesheetForm
          rotations={options}
          initialRotationId={options.some((o) => o.id === requestedRotationId) ? requestedRotationId! : options[0].id}
          userId={session.user.id}
        />
      )}
      <TimesheetList
        serverEntries={entries.map((e) => ({
          id: e.id,
          shiftDate: e.shiftDate,
          hours: e.hours,
          status: e.status,
          siteName: e.rotation.clinicalSite.name,
        }))}
        userId={session.user.id}
      />
    </div>
  );
}
