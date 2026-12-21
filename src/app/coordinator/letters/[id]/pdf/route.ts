import { notFound } from "next/navigation";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { loadPlacementLetter } from "@/lib/placement-letter-server";
import { letterPdfResponse, placementLetterFileName, renderPlacementLetterPdf, type LetterCopy } from "@/lib/placement-letter-pdf";

export const runtime = "nodejs";

// The hospital copy by default; ?copy=supervisor for the supervisor's, or
// ?student=<rotationId> for that student's.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole("COORDINATOR");
  const profile = await getCoordinatorProfileByUserId(session.user.id);
  const { id } = await params;
  const letter = await loadPlacementLetter(id);
  if (!letter || letter.programId !== profile.programId) notFound();
  const query = new URL(request.url).searchParams;
  const student = query.get("student");
  if (student && !letter.students.some((s) => s.rotationId === student)) notFound();
  const copy: LetterCopy = student
    ? { kind: "student", rotationId: student }
    : query.get("copy") === "supervisor"
      ? { kind: "supervisor" }
      : { kind: "hospital" };
  return letterPdfResponse(await renderPlacementLetterPdf(letter, copy), placementLetterFileName(letter, copy));
}
