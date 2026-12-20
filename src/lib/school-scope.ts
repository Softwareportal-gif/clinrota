import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/require-role";
import { ROLE_HOME } from "@/lib/role-routes";
import { ANATOMY_LEARNERS_INSTITUTION_ID } from "@/lib/institutions";

export type SchoolScope = {
  userId: string;
  institutionId: string;
  // Praxxt staff acting on a school, rather than the school's own administrator.
  isPraxxt: boolean;
  // Where the school's programmes page lives for this user.
  homePath: string;
};

// Who may manage a school's programmes, coordinators and administrators:
// its own administrators (always their own school, whatever id was sent),
// and Praxxt staff (any school, named by `institutionId`).
export async function requireSchoolManager(institutionId?: string | null): Promise<SchoolScope> {
  const session = await auth();
  if (!session?.user) redirect("/login");

  if (session.user.role === "SCHOOL_ADMIN") {
    await requireRole("SCHOOL_ADMIN");
    const user = await prisma.user.findUniqueOrThrow({ where: { id: session.user.id }, select: { institutionId: true } });
    return { userId: session.user.id, institutionId: user.institutionId, isPraxxt: false, homePath: "/school" };
  }
  if (session.user.role === "SUPER_ADMIN") {
    await requireRole("SUPER_ADMIN");
    const school = institutionId ? await prisma.institution.findUnique({ where: { id: institutionId } }) : null;
    if (!school || school.id === ANATOMY_LEARNERS_INSTITUTION_ID) redirect("/admin");
    return { userId: session.user.id, institutionId: school.id, isPraxxt: true, homePath: `/admin/schools/${school.id}` };
  }
  redirect(ROLE_HOME[session.user.role]);
}
