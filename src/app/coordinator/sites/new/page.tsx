import { requireRole } from "@/lib/require-role";
import { DashboardHeader } from "@/components/dashboard-header";
import { SiteForm } from "../site-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Add clinical site" };

export default async function NewSitePage() {
  await requireRole("COORDINATOR");

  return (
    <main className="pb-12">
      <DashboardHeader back={{ href: "/coordinator/sites", label: "Clinical sites" }} title="Add clinical site" />
      <div className="max-w-3xl px-4 py-8 sm:px-6">
        <SiteForm />
      </div>
    </main>
  );
}
