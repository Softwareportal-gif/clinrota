import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { NotificationsPage } from "@/components/notifications/notifications-page";

export const metadata: Metadata = { title: "Notifications" };

export default async function Page() {
  const session = await requireRole("ACADEMIC_COORDINATOR");
  return <NotificationsPage userId={session.user.id} role="ACADEMIC_COORDINATOR" />;
}
