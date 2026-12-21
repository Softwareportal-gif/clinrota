"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit-log";
import { consume, LIMITS } from "@/lib/rate-limit";
import { checkCriteria, MAX_CRITERIA_FILE_MB, pdfText, readCriteriaWithAI, type CriteriaDraft } from "@/lib/evaluation-criteria";

export type ReadState = { error?: string; draft?: CriteriaDraft; fileName?: string };

// Step 1: read the uploaded PDF (or pasted text) into criteria to check.
// Nothing is saved here.
export async function readCriteria(_prev: ReadState, formData: FormData): Promise<ReadState> {
  const session = await requireRole("COORDINATOR");
  if (!(await consume(`criteria:${session.user.id}`, LIMITS.criteriaRead))) {
    return { error: "You've read a lot of files in the last hour. Try again later." };
  }

  const file = formData.get("file");
  const pasted = String(formData.get("text") ?? "").trim();
  let text = pasted;
  let fileName = "Pasted text";

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_CRITERIA_FILE_MB * 1024 * 1024) return { error: `The file is larger than ${MAX_CRITERIA_FILE_MB} MB.` };
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) return { error: "Upload a PDF file, or paste the criteria as text." };
    try {
      text = await pdfText(new Uint8Array(await file.arrayBuffer()));
    } catch (err) {
      console.error("[criteria] PDF read failed:", err);
      return { error: "That PDF couldn't be opened. Check it isn't password-protected, or paste the criteria as text." };
    }
    fileName = file.name.slice(0, 150);
  } else if (!pasted) {
    return { error: "Choose a PDF, or paste the criteria." };
  }

  const result = await readCriteriaWithAI(text);
  if ("error" in result) return { error: result.error };
  return { draft: result, fileName };
}

// Step 2: the coordinator checked the criteria; they become the programme's.
// The draft comes back from the browser, so it's checked again in full.
export async function applyCriteria(draft: CriteriaDraft, fileName: string): Promise<{ error?: string }> {
  const session = await requireRole("COORDINATOR");
  const coordinator = await getCoordinatorProfileByUserId(session.user.id);
  const checked = checkCriteria(draft);
  if ("error" in checked) return { error: checked.error };

  const program = await prisma.program.findUniqueOrThrow({
    where: { id: coordinator.programId },
    include: { disciplineTemplate: { select: { extraLogFields: true } } },
  });
  const stamp = new Date().toISOString().slice(0, 19).replace("T", " ");

  const template = await prisma.disciplineTemplate.create({
    data: {
      // Template names are unique across Praxxt.
      name: `${checked.title} · ${program.name} · ${stamp} · ${program.id.slice(0, 6)}`,
      description: `Uploaded by ${session.user.name ?? "a coordinator"} for ${program.name}.`,
      rubric: checked.rubric,
      // Students keep logging the same case fields as before.
      extraLogFields: program.disciplineTemplate.extraLogFields ?? [],
      institutionId: program.institutionId,
      sourceFileName: String(fileName).slice(0, 150) || null,
      createdById: session.user.id,
    },
  });
  await prisma.program.update({ where: { id: program.id }, data: { disciplineTemplateId: template.id } });
  await logAudit({
    actorId: session.user.id,
    action: "EVALUATION_CRITERIA_UPLOADED",
    entityType: "Program",
    entityId: program.id,
    afterData: { disciplineTemplateId: template.id, fileName },
  });
  revalidatePath("/coordinator/criteria");
  return {};
}

// Back to one of Praxxt's standard tools, or criteria uploaded earlier.
export async function switchCriteria(_prev: { error?: string; done?: boolean }, formData: FormData) {
  const session = await requireRole("COORDINATOR");
  const coordinator = await getCoordinatorProfileByUserId(session.user.id);
  const templateId = String(formData.get("templateId") ?? "");
  const template = await prisma.disciplineTemplate.findUnique({ where: { id: templateId } });
  if (!template || (template.institutionId && template.institutionId !== coordinator.program.institutionId)) {
    return { error: "Choose criteria from the list." };
  }
  await prisma.program.update({ where: { id: coordinator.programId }, data: { disciplineTemplateId: template.id } });
  await logAudit({
    actorId: session.user.id,
    action: "EVALUATION_CRITERIA_CHANGED",
    entityType: "Program",
    entityId: coordinator.programId,
    afterData: { disciplineTemplateId: template.id },
  });
  revalidatePath("/coordinator/criteria");
  return { done: true };
}
