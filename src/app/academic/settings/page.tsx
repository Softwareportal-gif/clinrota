import type { Metadata } from "next";
import { requireRole } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { DashboardHeader } from "@/components/dashboard-header";
import { defaultReferencePrefix } from "@/lib/placement-letter";
import { LetterSettingsForm } from "@/app/coordinator/settings/letter-form";

export const metadata: Metadata = { title: "Signature & details" };

export default async function AcademicSettingsPage() {
  const session = await requireRole("ACADEMIC_COORDINATOR");
  const profile = await prisma.coordinatorProfile.findUniqueOrThrow({
    where: { userId: session.user.id },
    include: { program: { include: { institution: { select: { name: true } } } } },
  });
  return (
    <main className="pb-12">
      <DashboardHeader title="Signature & details" />
      <div className="max-w-2xl px-4 py-8 sm:px-6">
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="mb-1 text-base font-semibold text-gray-900">Eligibility letters</h2>
          <p className="mb-6 text-sm text-gray-600">
            You sign the eligibility letters you issue. The school logo, department and address come from the clinical coordinator&apos;s
            settings.
          </p>
          <LetterSettingsForm
            signatureDataUrl={profile.signatureDataUrl}
            defaultPrefix={defaultReferencePrefix(profile.program.institution.name, profile.program.name)}
            titlePlaceholder="Academic Coordinator"
            showPrefix={false}
            initial={{ letterTitle: profile.letterTitle ?? "", phone: profile.phone ?? "", letterRefPrefix: profile.program.letterRefPrefix ?? "" }}
          />
        </section>
      </div>
    </main>
  );
}
