import { requireRole } from "@/lib/require-role";
import { getStudentProfileByUserId } from "@/lib/student";
import { getPlacementSummaries } from "@/lib/placement-summary";
import { getStudentPlacementPeriod, placementChoicesProps } from "@/lib/student-placement-period";
import { BORDER, INK, TEXT_SECONDARY } from "../dashboard-sections/colors";
import { MyPlacementsSection } from "../dashboard-sections/my-placements-section";
import { RotationPreferencesSection } from "../dashboard-sections/rotation-preferences-section";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "My placements" };

// Everything about placements in one place: choosing hospitals while a
// placement period is open, then the placements once they're posted.
export default async function StudentPlacementsPage() {
  const session = await requireRole("STUDENT");
  const studentProfile = await getStudentProfileByUserId(session.user.id);
  const [placements, period] = await Promise.all([
    getPlacementSummaries(studentProfile.id),
    getStudentPlacementPeriod({
      id: studentProfile.id,
      cohortId: studentProfile.cohortId,
      institutionId: studentProfile.user.institutionId,
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold" style={{ color: INK }}>My placements</h1>
        <p className="mt-1 text-sm" style={{ color: TEXT_SECONDARY }}>
          Choose your hospitals when a placement period opens, then follow each placement and its to-do list here.
        </p>
      </div>

      {period.noLevel && (
        <div className="rounded-2xl bg-white p-5 text-sm" style={{ border: `1px solid ${BORDER}`, color: TEXT_SECONDARY }}>
          <p className="font-semibold" style={{ color: INK }}>You haven&apos;t been added to a level yet</p>
          <p className="mt-1">
            Placement periods open for a level, so you won&apos;t see one until your coordinator adds you to yours. Send them a
            message if you think this is wrong.
          </p>
        </div>
      )}

      <RotationPreferencesSection {...placementChoicesProps(period)} />

      <MyPlacementsSection placements={placements} showHeading={period.status !== "NO_CYCLE"} heading="Posted placements" />
    </div>
  );
}
