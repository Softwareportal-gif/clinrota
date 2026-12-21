import type { Metadata } from "next";
import { requireEligibilityIssuer } from "@/lib/require-role";
import { EligibilityPage } from "@/components/eligibility/eligibility-page";

export const metadata: Metadata = { title: "Eligibility letters" };

// For a clinical coordinator the school also lets issue eligibility letters.
export default async function CoordinatorEligibilityPage({ searchParams }: { searchParams: Promise<{ level?: string }> }) {
  const { profile } = await requireEligibilityIssuer();
  const { level } = await searchParams;
  return <EligibilityPage programId={profile.programId} basePath="/coordinator/eligibility" studentBase="/coordinator/students" level={level} />;
}
