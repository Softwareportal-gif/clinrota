"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";

export type SettingsState = { error?: string; done?: string } | undefined;

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2MB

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

  // Store logo as base64 data URI — no file storage service required.
  const logoFile = formData.get("logo") as File | null;
  let logoUrl: string | undefined;
  if (logoFile && logoFile.size > 0) {
    if (logoFile.size > MAX_LOGO_BYTES) return { error: "Logo must be under 2 MB." };
    const allowedTypes: Record<string, string> = { "image/png": "png", "image/jpeg": "jpeg", "image/jpg": "jpeg" };
    const mime = logoFile.type.toLowerCase();
    if (!allowedTypes[mime]) return { error: "Logo must be a PNG or JPG." };
    const bytes = Buffer.from(await logoFile.arrayBuffer());
    logoUrl = `data:${mime};base64,${bytes.toString("base64")}`;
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
