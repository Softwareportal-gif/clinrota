"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireProgrammeCoordinator, requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { cleanReferencePrefix } from "@/lib/placement-letter";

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

const MAX_SIGNATURE_BYTES = 1024 * 1024; // 1MB

const letterSchema = z.object({
  letterTitle: z.string().trim().max(120),
  phone: z.string().trim().max(40),
  letterRefPrefix: z.string().max(40),
});

// A clinical or academic coordinator's own details for the letters they
// sign, and the programme's reference prefix.
export async function saveLetterSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const { profile: coordinatorProfile } = await requireProgrammeCoordinator();

  const parsed = letterSchema.safeParse({
    letterTitle: String(formData.get("letterTitle") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    letterRefPrefix: String(formData.get("letterRefPrefix") ?? ""),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  let prefix: string | null = null;
  if (parsed.data.letterRefPrefix.trim()) {
    prefix = cleanReferencePrefix(parsed.data.letterRefPrefix);
    if (!prefix) return { error: "Use letters and numbers for the reference prefix, separated by /, e.g. ACHS/NUR." };
  }

  let signatureDataUrl: string | null | undefined;
  if (formData.get("removeSignature") === "on") signatureDataUrl = null;
  const file = formData.get("signature") as File | null;
  if (file && file.size > 0) {
    if (file.size > MAX_SIGNATURE_BYTES) return { error: "The signature image must be under 1 MB." };
    const mime = file.type.toLowerCase() === "image/jpg" ? "image/jpeg" : file.type.toLowerCase();
    if (mime !== "image/png" && mime !== "image/jpeg") return { error: "The signature must be a PNG or JPG." };
    signatureDataUrl = `data:${mime};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`;
  }

  await prisma.$transaction([
    prisma.coordinatorProfile.update({
      where: { id: coordinatorProfile.id },
      data: {
        letterTitle: parsed.data.letterTitle || null,
        phone: parsed.data.phone || null,
        ...(signatureDataUrl !== undefined && { signatureDataUrl }),
      },
    }),
    // Left alone when the form has no prefix field (the academic
    // coordinator's settings).
    ...(formData.has("letterRefPrefix")
      ? [prisma.program.update({ where: { id: coordinatorProfile.programId }, data: { letterRefPrefix: prefix } })]
      : []),
  ]);

  revalidatePath("/coordinator/settings");
  revalidatePath("/academic/settings");
  return { done: "Letter details saved." };
}
