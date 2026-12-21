import Link from "next/link";
import type { Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/format-date";
import { notificationHref } from "@/lib/notifications";
import { ROLE_HOME } from "@/lib/role-routes";
import { DashboardHeader } from "@/components/dashboard-header";
import { MarkAllRead } from "./mark-all-read";

// Everyone's notifications page: newest first, unread ones highlighted.
// Opening a notification marks it read.
export async function NotificationsPage({ userId, role }: { userId: string; role: Role }) {
  const notifications = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const unread = notifications.filter((n) => !n.isRead).length;
  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Notifications" />
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">{unread === 0 ? "You're all caught up." : `${unread} unread`}</p>
          {unread > 0 && <MarkAllRead />}
        </div>
        {notifications.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-500">No notifications yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {notifications.map((n) => {
              const href = notificationHref(role, n.relatedEntityType, n.relatedEntityId);
              const body = (
                <>
                  <p className={`text-sm ${n.isRead ? "text-gray-700" : "font-semibold text-gray-900"}`}>{n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm text-gray-600">{n.body}</p>}
                  <p className="mt-1 text-xs text-gray-400">{formatDateTime(n.createdAt)}</p>
                </>
              );
              return (
                <li key={n.id} className={n.isRead ? "" : "bg-blue-50/60"}>
                  {href ? (
                    <Link href={`${ROLE_HOME[role]}/notifications/${n.id}`} prefetch={false} className="block px-4 py-3 hover:bg-gray-50">
                      {body}
                    </Link>
                  ) : (
                    <div className="px-4 py-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
