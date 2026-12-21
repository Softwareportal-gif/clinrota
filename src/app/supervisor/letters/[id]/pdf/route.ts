import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { getSupervisorProfileByUserId } from "@/lib/supervisor";
import { loadPlacementLetter } from "@/lib/placement-letter-server";
import { letterPdfResponse, placementLetterFileName, renderPlacementLetterPdf } from "@/lib/placement-letter-pdf";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole("SUPERVISOR");
  const profile = await getSupervisorProfileByUserId(session.user.id);
  const { id } = await params;
  const letter = await loadPlacementLetter(id);
  if (!letter || letter.supervisorId !== profile.id) notFound();
  const copy = { kind: "supervisor" } as const;
  return letterPdfResponse(await renderPlacementLetterPdf(letter, copy), placementLetterFileName(letter, copy));
}
