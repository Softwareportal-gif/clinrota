import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { getStudentProfileByUserId } from "@/lib/student";
import { loadPlacementLetter } from "@/lib/placement-letter-server";
import { letterPdfResponse, placementLetterFileName, renderPlacementLetterPdf } from "@/lib/placement-letter-pdf";

export const runtime = "nodejs";

// A student's own copy of the letter for one of their placements, with
// their row highlighted.
export async function GET(_request: Request, { params }: { params: Promise<{ rotationId: string }> }) {
  const session = await requireRole("STUDENT");
  const profile = await getStudentProfileByUserId(session.user.id);
  const { rotationId } = await params;
  const entry = await prisma.placementLetterStudent.findFirst({
    where: { rotationId, rotation: { studentId: profile.id } },
  });
  if (!entry) notFound();
  const letter = await loadPlacementLetter(entry.letterId);
  if (!letter) notFound();
  const copy = { kind: "student", rotationId } as const;
  return letterPdfResponse(await renderPlacementLetterPdf(letter, copy), placementLetterFileName(letter, copy));
}
