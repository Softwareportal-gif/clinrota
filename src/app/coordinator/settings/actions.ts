"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { saveUploadedFile } from "@/lib/upload";

export type SettingsState = { error?: string; done?: string } | undefined;

const textSchema = z.object({
  address: z.string().max(500).optional(),
  certificateSignatoryName: z.string().max(200).optional(),
  certificateSignatoryTitle: z.string().max(200).optional(),
  departmentName: z.string().max(200).optional(),
});

export async function saveInstitutionSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);
  const institutionId = coordinatorProfile.program.institutionId;

  const parsed = textSchema.safeParse({
    address: (formData.get("address") as string | null) ?? undefined,
    certificateSignatoryName: (formData.get("certificateSignatoryName") as string | null) ?? undefined,
    certificateSignatoryTitle: (formData.get("certificateSignatoryTitle") as string | null) ?? undefined,
    departmentName: (formData.get("departmentName") as string | null) ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  // Handle optional logo upload
  const logoFile = formData.get("logo") as File | null;
  let logoUrl: string | undefined;
  if (logoFile && logoFile.size > 0) {
    const result = await saveUploadedFile(logoFile, "institution-logos");
    if ("error" in result) return { error: result.error };
    logoUrl = result.url;
  }

  await prisma.institutionSettings.upsert({
    where: { institutionId },
    create: {
      institutionId,
      ...(logoUrl !== undefined && { logoUrl }),
      address: parsed.data.address || null,
      certificateSignatoryName: parsed.data.certificateSignatoryName || null,
      certificateSignatoryTitle: parsed.data.certificateSignatoryTitle || null,
      departmentName: parsed.data.departmentName || null,
    },
    update: {
      ...(logoUrl !== undefined && { logoUrl }),
      address: parsed.data.address || null,
      certificateSignatoryName: parsed.data.certificateSignatoryName || null,
      certificateSignatoryTitle: parsed.data.certificateSignatoryTitle || null,
      departmentName: parsed.data.departmentName || null,
    },
  });

  revalidatePath("/coordinator/settings");
  return { done: "Settings saved." };
}
