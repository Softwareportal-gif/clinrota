import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { getStudentProfileByUserId } from "@/lib/student";
import { loadEligibilityLetter } from "@/lib/eligibility-server";
import { eligibilityPdfResponse, renderEligibilityLetterPdf } from "@/lib/eligibility-letter-pdf";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole("STUDENT");
  const profile = await getStudentProfileByUserId(session.user.id);
  const { id } = await params;
  const letter = await loadEligibilityLetter(id);
  if (!letter || letter.studentId !== profile.id) notFound();
  return eligibilityPdfResponse(letter, await renderEligibilityLetterPdf(letter));
}
