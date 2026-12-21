import { notFound } from "next/navigation";
import { requireEligibilityIssuer } from "@/lib/require-role";
import { loadEligibilityLetter } from "@/lib/eligibility-server";
import { eligibilityPdfResponse, renderEligibilityLetterPdf } from "@/lib/eligibility-letter-pdf";

// GET handler for the issuer's copy of an eligibility letter, in their
// own programme. Mounted under /academic and /coordinator/eligibility.
export async function issuerEligibilityPdf(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireEligibilityIssuer();
  const { id } = await params;
  const letter = await loadEligibilityLetter(id);
  if (!letter || letter.programId !== profile.programId) notFound();
  return eligibilityPdfResponse(letter, await renderEligibilityLetterPdf(letter));
}
