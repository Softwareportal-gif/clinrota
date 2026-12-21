import { requireRole } from "@/lib/require-role";
import { DashboardHeader } from "@/components/dashboard-header";
import { MessagesView } from "@/components/messaging/messages-view";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "New message" };

export default async function AcademicMessagesPage() {
  const session = await requireRole("ACADEMIC_COORDINATOR");

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Messages" />
      <div className="px-4 py-6 sm:px-6">
        <MessagesView basePath="/academic/messages" userId={session.user.id} role="ACADEMIC_COORDINATOR" pane={{ kind: "new" }} />
      </div>
    </main>
  );
}
