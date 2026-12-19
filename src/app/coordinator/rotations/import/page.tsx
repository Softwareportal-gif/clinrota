import { requireRole } from "@/lib/require-role";
import { DashboardHeader } from "@/components/dashboard-header";
import { RotationImportForm } from "./import-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Import rotation placements" };

export default async function RotationImportPage() {
  await requireRole("COORDINATOR");

  return (
    <main className="min-h-screen bg-gray-50">
      <DashboardHeader title="Import rotation placements" />
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">

        {/* Explainer */}
        <div className="rounded-lg border border-gray-200 bg-white p-5 text-sm text-gray-600 space-y-2">
          <p>
            Upload a CSV to bulk-assign students to their placement hospitals. The system matches each row to an
            existing student, clinical site, and supervisor — no manual selection needed.
          </p>
          <p className="font-medium text-gray-700">Required columns:</p>
          <ul className="list-disc pl-5 space-y-0.5 text-gray-600">
            <li><strong>Student Email</strong> — the student&apos;s registered email (or use Student ID instead)</li>
            <li><strong>Placement Hospital</strong> — exact name of the clinical site in the system</li>
            <li><strong>Supervisor Email</strong> — the supervisor&apos;s registered email</li>
            <li><strong>Start Date</strong> — format: YYYY-MM-DD (e.g. 2026-11-01)</li>
            <li><strong>End Date</strong> — format: YYYY-MM-DD (e.g. 2026-12-15)</li>
          </ul>
          <p className="text-gray-500">
            Optional: <strong>Student ID</strong>, <strong>Department</strong>
          </p>
        </div>

        {/* Sample download */}
        <div className="flex items-center gap-3">
          <a
            href="/coordinator/rotations/import/sample.csv"
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <svg className="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Download sample CSV
          </a>
          <span className="text-xs text-gray-400">Shows the exact format and column names</span>
        </div>

        <RotationImportForm />
      </div>
    </main>
  );
}
