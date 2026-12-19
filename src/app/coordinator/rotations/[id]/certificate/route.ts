import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { rotationPhase } from "@/lib/rotation-status";
import { SupervisorCertificateDocument, type CertificateData } from "../SupervisorCertificateDocument";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);

  const rotation = await prisma.rotation.findFirst({
    where: { id, programId: coordinatorProfile.programId },
  });
  if (!rotation) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (rotationPhase(rotation) !== "COMPLETED") {
    return NextResponse.json({ error: "Only available for completed rotations." }, { status: 400 });
  }

  const fullRotation = await prisma.rotation.findUnique({
    where: { id: rotation.id },
    include: {
      student: { include: { user: { select: { name: true } } } },
      supervisor: { include: { user: { select: { name: true, email: true } } } },
      clinicalSite: { select: { name: true } },
      siteDepartment: { select: { name: true } },
      logEntries: { select: { id: true }, where: { status: "APPROVED" } },
    },
  });
  if (!fullRotation) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const [institution, settings] = await Promise.all([
    prisma.institution.findUnique({
      where: { id: coordinatorProfile.program.institutionId },
      select: { name: true },
    }),
    prisma.institutionSettings.findUnique({
      where: { institutionId: coordinatorProfile.program.institutionId },
    }),
  ]);

  const msPerDay = 86400000;
  const durationDays = Math.round((fullRotation.endDate.getTime() - fullRotation.startDate.getTime()) / msPerDay) + 1;
  const workingDays = Math.round(durationDays * 5 / 7);
  const totalHours = workingDays * 8;

  const certData: CertificateData = {
    supervisorName: fullRotation.supervisor.user.name ?? "Supervisor",
    supervisorTitle: fullRotation.supervisor.professionalTitle ?? null,
    studentName: fullRotation.student.user.name ?? "Student",
    clinicalSiteName: fullRotation.clinicalSite.name ?? "Clinical site",
    departmentName: fullRotation.siteDepartment?.name ?? null,
    startDate: fullRotation.startDate,
    endDate: fullRotation.endDate,
    totalCases: fullRotation.logEntries.length,
    totalHours,
    institutionName: institution?.name ?? "Institution",
    institutionDepartment: settings?.departmentName ?? null,
    institutionAddress: settings?.address ?? null,
    signatoryName: settings?.certificateSignatoryName ?? null,
    signatoryTitle: settings?.certificateSignatoryTitle ?? null,
    logoUrl: settings?.logoUrl
      ? settings.logoUrl.startsWith("data:")
        ? settings.logoUrl
        : `${process.env.NEXTAUTH_URL ?? ""}${settings.logoUrl}`
      : null,
  };

  const buffer = await renderToBuffer(SupervisorCertificateDocument({ data: certData }));
  const studentSlug = certData.studentName.replace(/\s+/g, "-").toLowerCase();
  const body = new Blob([buffer as unknown as BlobPart], { type: "application/pdf" });

  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="supervisor-certificate-${studentSlug}.pdf"`,
    },
  });
}
