"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireProgrammeCoordinator } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { ROLE_HOME } from "@/lib/role-routes";

// Opens another programme this coordinator works in. Everything they see
// afterwards is that programme's.
export async function switchProgramme(programId: string): Promise<void> {
  const { session, profile } = await requireProgrammeCoordinator();
  const allowed = await prisma.coordinatorProgramme.findUnique({
    where: { coordinatorProfileId_programId: { coordinatorProfileId: profile.id, programId } },
  });
  if (allowed && programId !== profile.programId) {
    await prisma.coordinatorProfile.update({ where: { id: profile.id }, data: { programId } });
  }
  // The sidebar (in the layout) names the programme too, so the whole
  // portal is rendered again, not just the page.
  revalidatePath(ROLE_HOME[session.user.role], "layout");
  redirect(ROLE_HOME[session.user.role]);
}
