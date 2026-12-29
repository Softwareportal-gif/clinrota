import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { ScoringSettingsPage } from "@/components/scoring-settings/scoring-settings-page";

export const metadata: Metadata = { title: "Clinical score" };

export default async function AcademicScoringSettingsPage() {
  const session = await requireRole("ACADEMIC_COORDINATOR");
  const profile = await getCoordinatorProfileByUserId(session.user.id);
  return <ScoringSettingsPage programId={profile.programId} programName={profile.program.name} />;
}
