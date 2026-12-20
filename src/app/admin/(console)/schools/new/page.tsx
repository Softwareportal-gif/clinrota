import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { DashboardHeader } from "@/components/dashboard-header";
import { NewSchoolForm } from "../school-forms";

export const metadata: Metadata = { title: "New school" };

export default async function NewSchoolPage() {
  await requireRole("SUPER_ADMIN");
  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader back={{ href: "/admin", label: "Schools" }} title="New school" />
      <div className="mx-auto max-w-2xl space-y-6 px-6 py-8">
        <NewSchoolForm />
      </div>
    </main>
  );
}
