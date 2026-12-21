import { notFound } from "next/navigation";
import { requireAgency } from "@/lib/require-role";
import { logAudit } from "@/lib/audit-log";
import { loadEligibilityLetter } from "@/lib/eligibility-server";
import { eligibilityPdfResponse, renderEligibilityLetterPdf } from "@/lib/eligibility-letter-pdf";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, profile } = await requireAgency();
  const { id } = await params;
  const letter = await loadEligibilityLetter(id);
  if (!letter || letter.regulatoryBody !== profile.regulatoryBody || !letter.program.institution.isActive) notFound();
  await logAudit({ actorId: session.user.id, action: "AGENCY_DOWNLOADED_LETTER", entityType: "EligibilityLetter", entityId: letter.id });
  return eligibilityPdfResponse(letter, await renderEligibilityLetterPdf(letter));
}
