import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { clinicalRecordResponse } from "@/components/clinical-record/render";

// @react-pdf/renderer needs Node APIs, so not the Edge runtime.
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ rotationId: string }> }) {
  const { rotationId } = await params;
  const session = await requireRole("ACADEMIC_COORDINATOR");
  const profile = await getCoordinatorProfileByUserId(session.user.id);
  return clinicalRecordResponse(rotationId, profile.programId);
}
