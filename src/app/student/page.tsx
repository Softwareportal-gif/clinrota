import { requireRole } from "@/lib/require-role";
import { getStudentProfileByUserId } from "@/lib/student";
import { getStudentRecordData } from "@/lib/student-record";
import { getPlacementSummaries } from "@/lib/placement-summary";
import { getStudentPlacementPeriod, placementChoicesProps } from "@/lib/student-placement-period";
import { getEffectiveDocStatus } from "@/lib/compliance-status";
import { prisma } from "@/lib/prisma";
import { WelcomeBanner } from "./dashboard-sections/welcome-banner";
import { RotationPreferencesSection } from "./dashboard-sections/rotation-preferences-section";
import { MyPlacementsSection } from "./dashboard-sections/my-placements-section";
import { RequiredDocumentsSection, type DocumentRow } from "./dashboard-sections/required-documents-section";
import { ClinicalLogQuickAdd } from "./dashboard-sections/clinical-log-quick-add";
import { ProfileSection } from "./dashboard-sections/profile-section";
import { canLogAgainst } from "@/lib/rotation-status";
import { formatDate } from "@/lib/format-date";
import type { Metadata } from "next";
import { EligibilityRecord } from "@/components/eligibility/eligibility-record";

// The layout's "%s · Praxxt" template only reaches child pages, not this one.
export const metadata: Metadata = { title: "Dashboard · Praxxt" };

// Priority-ordered — only the single most urgent thing surfaces in the
// welcome banner nudge, not a stacked list; a student with several things
// pending still gets one clear next step, not a wall of alerts.
function computeNudge(params: {
  urgentDocCount: number;
  overdueChecklistCount: number;
  preferenceStatus: string;
  preferenceDeadline: Date | null;
}): string | null {
  const { urgentDocCount, overdueChecklistCount, preferenceStatus, preferenceDeadline } = params;
  // The same things the "items need your attention" badge counts, in words.
  const parts = [
    urgentDocCount > 0 ? `${urgentDocCount} document${urgentDocCount === 1 ? "" : "s"}` : null,
    overdueChecklistCount > 0 ? `${overdueChecklistCount} placement to-do${overdueChecklistCount === 1 ? "" : "s"}` : null,
  ].filter((p): p is string => p !== null);
  if (parts.length > 0) {
    const total = urgentDocCount + overdueChecklistCount;
    return `${parts.join(" and ")} need${total === 1 ? "s" : ""} your attention.`;
  }
  if (preferenceStatus === "DRAFT" && preferenceDeadline) {
    return `Choose the hospitals you would like for your placement by ${formatDate(preferenceDeadline)}.`;
  }
  return null;
}

export default async function StudentDashboard() {
  const session = await requireRole("STUDENT");
  const studentProfile = await getStudentProfileByUserId(session.user.id);

  const data = await getStudentRecordData(studentProfile.id);
  if (!data) throw new Error("Student record not found.");
  const { student, rotations, compliance } = data;

  const placements = await getPlacementSummaries(studentProfile.id);
  // Open to-dos on running placements the student can act on. Documents are
  // counted once, below, not again as each placement's documents to-do; the
  // supervisor's evaluation isn't the student's to do.
  const overdueChecklistCount = placements
    .filter((p) => p.status === "ACTIVE")
    .reduce((sum, p) => sum + p.checklist.filter((c) => !c.done && c.actionHref && c.label !== "Required documents").length, 0);

  const documentRows: DocumentRow[] = await (async () => {
    const docs = await prisma.complianceDocument.findMany({ where: { studentId: studentProfile.id } });
    const docByType = new Map(docs.map((d) => [d.requiredDocumentTypeId, d]));
    return compliance.map((c) => {
      const doc = docByType.get(c.requiredDocumentTypeId);
      return {
        requiredDocumentTypeId: c.requiredDocumentTypeId,
        name: c.name,
        status: getEffectiveDocStatus(doc),
        expiryDate: c.expiryDate,
        fileUrl: doc?.fileUrl ?? null,
        rejectionReason: doc?.rejectionReason ?? null,
      };
    });
  })();
  const urgentDocCount = documentRows.filter((d) =>
    ["MISSING", "EXPIRING_SOON", "EXPIRED", "REJECTED"].includes(d.status)
  ).length;

  const period = await getStudentPlacementPeriod({
    id: studentProfile.id,
    cohortId: student.cohortId,
    institutionId: student.user.institutionId,
  });
  const preferenceStatus = period.status;
  const hasActiveRotation = rotations.some((r) => canLogAgainst(r));

  const cohortLabel = student.cohort
    ? `${student.cohort.name} · ${student.cohort.academicYear} ${student.cohort.term}`
    : null;

  const nudge = computeNudge({
    urgentDocCount,
    overdueChecklistCount,
    preferenceStatus,
    preferenceDeadline: period.open ? period.deadline : null,
  });

  return (
    <>
      <WelcomeBanner name={student.user.name} nudge={nudge} />

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <RotationPreferencesSection {...placementChoicesProps(period)} />

          <MyPlacementsSection placements={placements} limit={3} />
        </div>

        <div className="flex flex-col gap-6">
          <EligibilityRecord studentId={studentProfile.id} editable={false} pdfBase="/student/eligibility" />
          <RequiredDocumentsSection documents={documentRows} />

          <ClinicalLogQuickAdd hasActiveRotation={hasActiveRotation} activeRotation={placements.find((p) => p.status === "ACTIVE") ?? null} />
        </div>
      </div>

      <ProfileSection
        name={student.user.name}
        programName={student.program.name}
        cohortLabel={cohortLabel}
        phone={student.phone}
        areasOfInterest={student.areasOfInterest}
        personalStatement={student.personalStatement}
      />
    </>
  );
}
