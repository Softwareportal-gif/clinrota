import { prisma } from "@/lib/prisma";

export type SitePlaces = { limit: number | null; taken: number };

const overlaps = (start: Date, end: Date) => ({ startDate: { lte: end }, endDate: { gte: start } });

// How many students each site can take between `start` and `end`, and how
// many places are already taken by rotations and by proposals not yet
// posted in other batches. The limit is the sum of the site's department
// capacity windows that cover those dates, else the site's own maximum,
// else none.
export async function sitePlaces(
  siteIds: string[],
  start: Date,
  end: Date,
  excludeBatchId?: string
): Promise<Map<string, SitePlaces>> {
  const [sites, rotationCounts, proposalCounts] = await Promise.all([
    prisma.clinicalSite.findMany({
      where: { id: { in: siteIds } },
      include: { departments: { include: { capacities: { where: overlaps(start, end) } } } },
    }),
    prisma.rotation.groupBy({
      by: ["clinicalSiteId"],
      where: { clinicalSiteId: { in: siteIds }, status: { not: "CANCELLED" }, ...overlaps(start, end) },
      _count: { _all: true },
    }),
    prisma.placementProposal.groupBy({
      by: ["clinicalSiteId"],
      where: {
        clinicalSiteId: { in: siteIds },
        status: "PROPOSED",
        batch: { ...overlaps(start, end), ...(excludeBatchId ? { id: { not: excludeBatchId } } : {}) },
      },
      _count: { _all: true },
    }),
  ]);
  const rotationsBySite = new Map(rotationCounts.map((r) => [r.clinicalSiteId, r._count._all]));
  const proposalsBySite = new Map(proposalCounts.map((p) => [p.clinicalSiteId, p._count._all]));

  return new Map(
    sites.map((site) => {
      // A department with several windows over the dates is limited by its
      // tightest one.
      const departmentLimits = site.departments
        .filter((d) => d.capacities.length > 0)
        .map((d) => Math.min(...d.capacities.map((c) => c.maxStudents)));
      const limit =
        departmentLimits.length > 0 ? departmentLimits.reduce((a, b) => a + b, 0) : site.maxStudentCapacity;
      return [
        site.id,
        { limit, taken: (rotationsBySite.get(site.id) ?? 0) + (proposalsBySite.get(site.id) ?? 0) },
      ];
    })
  );
}

// The supervisor to suggest for each site: whoever supervises most
// rotations there, else the first supervisor listed for its wards.
export async function defaultSupervisors(siteIds: string[]): Promise<Map<string, string>> {
  const [usage, eligible] = await Promise.all([
    prisma.rotation.groupBy({
      by: ["clinicalSiteId", "supervisorId"],
      where: { clinicalSiteId: { in: siteIds }, status: { not: "CANCELLED" } },
      _count: { _all: true },
    }),
    prisma.wardSupervisorEligibility.findMany({
      where: { clinicalSiteId: { in: siteIds } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const result = new Map<string, string>();
  const best = new Map<string, number>();
  for (const u of usage) {
    if (u._count._all > (best.get(u.clinicalSiteId) ?? 0)) {
      best.set(u.clinicalSiteId, u._count._all);
      result.set(u.clinicalSiteId, u.supervisorId);
    }
  }
  for (const e of eligible) {
    if (!result.has(e.clinicalSiteId)) result.set(e.clinicalSiteId, e.supervisorProfileId);
  }
  return result;
}
