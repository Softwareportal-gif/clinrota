import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getClinicalRecordData } from "@/lib/clinical-record";
import { ClinicalRecordDocument } from "./clinical-record-document";

// One placement's clinical record as a PDF, opened in the browser so it can
// be printed straight away. Only for staff of the placement's programme.
export async function clinicalRecordResponse(rotationId: string, programId: string): Promise<NextResponse> {
  const data = await getClinicalRecordData(rotationId);
  if (!data || data.rotation.programId !== programId) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const buffer = await renderToBuffer(ClinicalRecordDocument({ data, printedAt: new Date() }));
  const safe = (s: string) => s.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  const fileName = `${safe(data.rotation.student.studentIdNumber)}-${safe(data.rotation.clinicalSite.name)}-clinical-record.pdf`;

  // Node's Buffer is a valid body at runtime; see the student record route.
  const body = new Blob([buffer as unknown as BlobPart], { type: "application/pdf" });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
