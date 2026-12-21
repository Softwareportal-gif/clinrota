import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { EligibilityPage } from "@/components/eligibility/eligibility-page";

export const metadata: Metadata = { title: "Eligibility letters" };

export default async function AcademicHome({ searchParams }: { searchParams: Promise<{ level?: string }> }) {
  const session = await requireRole("ACADEMIC_COORDINATOR");
  const profile = await getCoordinatorProfileByUserId(session.user.id);
  const { level } = await searchParams;
  return <EligibilityPage programId={profile.programId} basePath="/academic" studentBase="/academic/students" level={level} />;
}
