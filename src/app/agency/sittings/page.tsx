import type { Metadata } from "next";
import { requireAgency } from "@/lib/require-role";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format-date";
import { regulatoryBody } from "@/lib/regulatory-bodies";
import { DashboardHeader } from "@/components/dashboard-header";
import { AddSittingForm, SittingToggle } from "./sitting-forms";

export const metadata: Metadata = { title: "Examination sittings" };

// The council's examination sittings. Schools pick an open sitting when
// issuing letters, so every school names the examination the same way.
export default async function SittingsPage() {
  const { profile } = await requireAgency();
  const body = regulatoryBody(profile.regulatoryBody);
  const sittings = await prisma.examinationSitting.findMany({
    where: { regulatoryBody: profile.regulatoryBody },
    orderBy: [{ isOpen: "desc" }, { createdAt: "desc" }],
    include: { _count: { select: { letters: true } } },
  });
  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Examination sittings" />
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        <p className="text-sm text-gray-600">
          Open a sitting for each examination the {body?.name ?? "council"} runs. While a sitting is open, schools choose it when they
          issue letters, so you can filter candidates by sitting. Close it once its entries are done.
        </p>
        <AddSittingForm />
        {sittings.length === 0 ? (
          <p className="text-sm text-gray-500">No sittings yet. Until you add one, schools type the examination name themselves.</p>
        ) : (
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
            {sittings.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-gray-900">{x.name}</p>
                  <p className="text-xs text-gray-500">
                    {x.isOpen ? "Open" : "Closed"} · {x._count.letters} letter{x._count.letters === 1 ? "" : "s"} · added {formatDate(x.createdAt)}
                  </p>
                </div>
                <SittingToggle sittingId={x.id} isOpen={x.isOpen} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
