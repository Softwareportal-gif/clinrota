import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { DashboardHeader } from "@/components/dashboard-header";
import { NewSchoolForm } from "../school-forms";

export const metadata: Metadata = { title: "New school" };

export default async function NewSchoolPage() {
  await requireRole("SUPER_ADMIN");
  return (
    <main className="pb-12">
      <DashboardHeader back={{ href: "/admin", label: "Schools" }} title="New school" />
      <div className="max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <NewSchoolForm />
      </div>
    </main>
  );
}
