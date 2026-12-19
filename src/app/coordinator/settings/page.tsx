import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { getCoordinatorProfileByUserId } from "@/lib/coordinator";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Institution settings" };

export default async function SettingsPage() {
  const session = await requireRole("COORDINATOR");
  const coordinatorProfile = await getCoordinatorProfileByUserId(session.user.id);
  const institutionId = coordinatorProfile.program.institutionId;

  const [institution, settings] = await Promise.all([
    prisma.institution.findUnique({ where: { id: institutionId }, select: { name: true } }),
    prisma.institutionSettings.findUnique({ where: { institutionId } }),
  ]);

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Institution settings" />
      <div className="mx-auto max-w-2xl px-6 py-8 space-y-6">
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-1">Certificate branding</h2>
          <p className="text-sm text-gray-600 mb-6">
            These details appear on supervisor acknowledgment certificates sent when students complete a rotation.
            Your institution&apos;s name (<strong>{institution?.name}</strong>) is always used automatically.
          </p>
          <SettingsForm
            logoUrl={settings?.logoUrl ?? null}
            initial={{
              address: settings?.address ?? "",
              certificateSignatoryName: settings?.certificateSignatoryName ?? "",
              certificateSignatoryTitle: settings?.certificateSignatoryTitle ?? "",
              departmentName: settings?.departmentName ?? "",
            }}
          />
        </section>
      </div>
    </main>
  );
}
