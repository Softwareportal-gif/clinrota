import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

// The coordinator profile, with the programme they're working in now.
export async function getCoordinatorProfileByUserId(userId: string) {
  return prisma.coordinatorProfile.findUniqueOrThrow({
    where: { userId },
    include: { program: true },
  });
}

// Coordinator profiles (clinical or academic) that work in any of these
// programmes, whichever one they have open right now.
export function coordinatesAny(programIds: string[]): Prisma.CoordinatorProfileWhereInput {
  return { OR: [{ programId: { in: programIds } }, { programmes: { some: { programId: { in: programIds } } } }] };
}

// Every programme this coordinator may switch to, current one included.
export async function coordinatorProgrammes(profile: { id: string; programId: string }) {
  const rows = await prisma.program.findMany({
    where: { OR: [{ id: profile.programId }, { coordinatorAssignments: { some: { coordinatorProfileId: profile.id } } }] },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return rows;
}
