"use client";

import { useState } from "react";
import Papa from "papaparse";
import {
  validateRotationRows,
  confirmRotationImport,
  type RawRotationRow,
  type RotationRowResult,
} from "./actions";

type Phase = "empty" | "parsed" | "validating" | "validated" | "importing" | "done";

// Accept flexible header names from real spreadsheets
const HEADER_ALIASES: Record<keyof RawRotationRow, string[]> = {
  studentEmail:      ["studentemail", "email", "emailaddress"],
  studentId:         ["studentid", "studentidnumber", "idnumber", "indexnumber", "matricnumber", "studentnumber"],
  placementHospital: ["placementhospital", "hospital", "clinicalsite", "site", "facility", "placementsite"],
  department:        ["department", "ward", "unit", "sitedepartment"],
  supervisorEmail:   ["supervisoremail", "supervisor", "supervisoremailaddress", "clinicalinstructor"],
  startDate:         ["startdate", "start", "rotationstartdate", "from"],
  endDate:           ["enddate", "end", "rotationenddate", "to"],
};
const normalizeHeader = (h: string) => h.toLowerCase().replace(/[\s_.\-]/g, "");

function toRawRow(r: Record<string, string>): RawRotationRow {
  const byHeader = new Map(Object.entries(r).map(([k, v]) => [normalizeHeader(k), v?.trim() ?? ""]));
  const pick = (field: keyof RawRotationRow) =>
    HEADER_ALIASES[field].map((alias) => byHeader.get(alias)).find((v) => v !== undefined) ?? "";
  return {
    studentEmail:      pick("studentEmail"),
    studentId:         pick("studentId"),
    placementHospital: pick("placementHospital"),
    department:        pick("department"),
    supervisorEmail:   pick("supervisorEmail"),
    startDate:         pick("startDate"),
    endDate:           pick("endDate"),
  };
}

export function RotationImportForm() {
  const [phase, setPhase] = useState<Phase>("empty");
  const [fileName, setFileName] = useState("");
  const [rawRows, setRawRows] = useState<RawRotationRow[]>([]);
  const [results, setResults] = useState<RotationRowResult[]>([]);
  const [importResult, setImportResult] = useState<{ created: number; skipped: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    setImportResult(null);
    setFileName(file.name);
    setPhase("parsed");

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (parsed) => {
        if (!parsed.data.length) {
          setError("The file appears to be empty.");
          setPhase("empty");
          return;
        }
        const rows = parsed.data.map(toRawRow);
        setRawRows(rows);
        setPhase("validating");
        const validated = await validateRotationRows(rows);
        setResults(validated);
        setPhase("validated");
      },
      error: () => {
        setError("Could not parse the file. Make sure it's a valid CSV.");
        setPhase("empty");
      },
    });
  }

  async function handleConfirm() {
    setPhase("importing");
    const result = await confirmRotationImport(rawRows);
    setImportResult(result);
    setPhase("done");
  }

  const okCount = results.filter((r) => r.status === "ok").length;
  const errCount = results.filter((r) => r.status === "error").length;

  if (phase === "done" && importResult) {
    return (
      <div className="rounded-lg border border-green-200 bg-green-50 p-6 text-center">
        <p className="text-lg font-semibold text-green-800">Import complete</p>
        <p className="mt-1 text-sm text-green-700">
          <strong>{importResult.created}</strong> rotation{importResult.created !== 1 ? "s" : ""} created
          {importResult.skipped > 0 && `, ${importResult.skipped} row${importResult.skipped !== 1 ? "s" : ""} skipped due to errors`}.
        </p>
        <a
          href="/coordinator/rotations"
          className="mt-4 inline-block rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          View rotations
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* File drop zone */}
      {phase === "empty" && (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 bg-white px-6 py-12 text-center hover:border-teal-500">
          <svg className="h-10 w-10 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
          <span className="text-sm font-medium text-gray-700">Drop CSV here or click to browse</span>
          <span className="text-xs text-gray-500">Required columns: Student Email, Placement Hospital, Supervisor Email, Start Date, End Date</span>
          <input
            type="file"
            accept=".csv"
            className="sr-only"
            onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }}
          />
        </label>
      )}

      {/* Loading states */}
      {(phase === "parsed" || phase === "validating") && (
        <div className="rounded-lg border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">
          {phase === "parsed" ? `Reading ${fileName}…` : "Checking students, sites, and supervisors…"}
        </div>
      )}

      {/* Validation results */}
      {(phase === "validated" || phase === "importing") && results.length > 0 && (
        <>
          <div className="flex items-center gap-4 text-sm">
            <span className="font-medium text-gray-700">{fileName}</span>
            <span className="text-green-700">{okCount} ready</span>
            {errCount > 0 && <span className="text-red-600">{errCount} with errors</span>}
          </div>

          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full text-xs">
              <thead className="bg-gray-50 text-left text-gray-500">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Placement hospital</th>
                  <th className="px-3 py-2">Supervisor</th>
                  <th className="px-3 py-2">Dates</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {results.map((r) => (
                  <tr key={r.row} className={r.status === "error" ? "bg-red-50" : ""}>
                    <td className="px-3 py-2 text-gray-400">{r.row}</td>
                    <td className="px-3 py-2">
                      {r.studentName ?? (
                        <span className="text-gray-400">{r.raw.studentEmail || r.raw.studentId || "—"}</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {r.clinicalSiteName ?? <span className="text-gray-400">{r.raw.placementHospital || "—"}</span>}
                    </td>
                    <td className="px-3 py-2">
                      {r.supervisorName ?? <span className="text-gray-400">{r.raw.supervisorEmail || "—"}</span>}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {r.raw.startDate} – {r.raw.endDate}
                    </td>
                    <td className="px-3 py-2">
                      {r.status === "ok" ? (
                        <span className="inline-flex items-center gap-1 text-green-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-green-500" />Ready
                        </span>
                      ) : (
                        <span className="text-red-600">
                          {r.errors.map((e, i) => <span key={i} className="block">{e}</span>)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          {okCount > 0 && (
            <div className="flex items-center gap-4">
              <button
                onClick={handleConfirm}
                disabled={phase === "importing"}
                className="rounded-md bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {phase === "importing"
                  ? "Creating rotations…"
                  : `Create ${okCount} rotation${okCount !== 1 ? "s" : ""}`}
              </button>
              {errCount > 0 && (
                <p className="text-xs text-gray-500">
                  {errCount} row{errCount !== 1 ? "s" : ""} with errors will be skipped.
                </p>
              )}
            </div>
          )}

          {okCount === 0 && (
            <p className="text-sm text-red-600">All rows have errors — fix the CSV and try again.</p>
          )}

          <button
            onClick={() => { setPhase("empty"); setRawRows([]); setResults([]); setFileName(""); }}
            className="text-xs text-gray-400 underline hover:text-gray-600"
          >
            Upload a different file
          </button>
        </>
      )}
    </div>
  );
}
