import type { Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ROLE_HOME } from "@/lib/role-routes";

export async function unreadNotificationCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, isRead: false } });
}

// Where a notification takes this person, from what it's about. Null when
// there's no page for it in their portal (the notice itself is enough).
export function notificationHref(role: Role, type: string | null, id: string | null): string | null {
  if (!type || !id) return null;
  const home = ROLE_HOME[role];
  switch (type) {
    case "LogEntry":
      if (role === "STUDENT") return `/student/log/${id}`;
      if (role === "SUPERVISOR") return `/supervisor/review/${id}`;
      return null;
    case "Rotation":
      if (role === "STUDENT") return `/student/placements/${id}`;
      if (role === "COORDINATOR") return `/coordinator/rotations/${id}`;
      return null;
    case "PlacementBatch":
      return role === "SUPERVISOR" ? "/supervisor" : role === "COORDINATOR" ? `/coordinator/placements/${id}` : null;
    case "PreferenceCycle":
      return role === "STUDENT" ? "/student/preferences" : null;
    case "ComplianceDocument":
      return role === "STUDENT" ? "/student/compliance" : null;
    case "WardAssignment":
      return role === "SUPERVISOR" ? "/supervisor/ward-review" : null;
    case "UnitEvaluationRequest":
      if (role === "STUDENT") return `/student/unit-evaluations/${id}`;
      if (role === "COORDINATOR") return "/coordinator/unit-evaluations";
      return null;
    case "EligibilityLetter":
      if (role === "STUDENT") return "/student";
      if (role === "AGENCY") return `/agency/letters/${id}`;
      if (role === "ACADEMIC_COORDINATOR" || role === "COORDINATOR") return role === "COORDINATOR" ? "/coordinator/eligibility" : home;
      return null;
    default:
      return null;
  }
}

// GET <portal>/notifications/<id>: marks it read and goes where it points.
export function openNotificationRoute(role: Role) {
  return async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { auth } = await import("@/auth");
    const session = await auth();
    const home = ROLE_HOME[role];
    const { id } = await params;
    if (!session?.user || session.user.role !== role) return Response.redirect(new URL("/login", request.url));
    const n = await prisma.notification.findFirst({ where: { id, userId: session.user.id } });
    if (!n) return Response.redirect(new URL(`${home}/notifications`, request.url));
    if (!n.isRead) await prisma.notification.update({ where: { id: n.id }, data: { isRead: true } });
    const href = notificationHref(role, n.relatedEntityType, n.relatedEntityId) ?? `${home}/notifications`;
    return Response.redirect(new URL(href, request.url));
  };
}
