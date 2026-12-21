"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ordinal } from "@/lib/placement-allocation";
import { moveProposal, postProposals, setGroupSupervisor, setProposalRemoved, type PostResult } from "../actions";

export type ProposalRowData = {
  id: string;
  studentName: string;
  detail: string;
  choiceRank: number | null;
  choiceSource: "SHEET" | "PORTAL" | "NONE";
  choiceNames: string[];
  choiceIds: string[];
  clinicalSiteId: string | null;
  missingDocs: string[];
};

type SiteOption = { id: string; name: string; left: number | null };
type Option = { id: string; name: string };

type Group = {
  id: string;
  name: string;
  limit: number | null;
  used: number;
  contractIssue: boolean;
  supervisorId: string;
};

const SOURCE_LABEL = { SHEET: "from the list", PORTAL: "from the portal", NONE: "no choices given" } as const;

function ChoiceBadge({ row }: { row: ProposalRowData }) {
  if (!row.clinicalSiteId) return null;
  if (row.choiceRank === null) {
    return <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Placed by you</span>;
  }
  const tone = row.choiceRank === 1 ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{ordinal(row.choiceRank)} choice</span>;
}

function ProposalRow({
  batchId,
  group,
  row,
  siteOptions,
  onResult,
}: {
  batchId: string;
  group: Group | null;
  row: ProposalRowData;
  siteOptions: SiteOption[];
  onResult: (r: PostResult) => void;
}) {
  const [pending, start] = useTransition();
  // Their own choices first, then every other hospital.
  const ordered = [
    ...row.choiceIds.flatMap((id) => siteOptions.filter((s) => s.id === id)),
    ...siteOptions.filter((s) => !row.choiceIds.includes(s.id)),
  ];
  const label = (s: SiteOption) => {
    const rank = row.choiceIds.indexOf(s.id);
    const left = s.left === null ? "" : s.left > 0 ? ` (${s.left} left)` : " (full)";
    return `${rank >= 0 ? `${ordinal(rank + 1)} choice: ` : ""}${s.name}${left}`;
  };

  return (
    <li className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 ${pending ? "opacity-60" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-gray-900">
          {row.studentName} <ChoiceBadge row={row} />
          {row.missingDocs.length > 0 && (
            <span title={row.missingDocs.join(", ")} className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">
              {row.missingDocs.length} document{row.missingDocs.length === 1 ? "" : "s"} missing
            </span>
          )}
        </p>
        <p className="truncate text-xs text-gray-500">
          {[row.detail, row.choiceNames.length ? `Choices ${SOURCE_LABEL[row.choiceSource]}: ${row.choiceNames.map((n, i) => `${i + 1}. ${n}`).join(", ")}` : SOURCE_LABEL.NONE]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <select
        aria-label={`Hospital for ${row.studentName}`}
        value={row.clinicalSiteId ?? ""}
        disabled={pending}
        onChange={(e) => start(async () => onResult(await moveProposal(row.id, e.target.value || null)))}
        className="max-w-56 rounded-md border border-gray-300 px-2 py-1.5 text-xs"
      >
        <option value="">{group ? "Move to…" : "Choose a hospital…"}</option>
        {ordered.map((s) => (
          <option key={s.id} value={s.id}>
            {label(s)}
          </option>
        ))}
      </select>
      {group && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              let result = await postProposals(batchId, group.id, { proposalId: row.id });
              if (result.needsAcknowledgement) {
                if (!window.confirm(`${row.studentName} is missing required documents, or the hospital agreement has expired. Post anyway?`)) return;
                result = await postProposals(batchId, group.id, { proposalId: row.id, acknowledged: true });
              }
              onResult(result);
            })
          }
          className="rounded-md border border-gray-300 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          Post
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => onResult(await setProposalRemoved(row.id, true)))}
        className="text-xs text-gray-500 hover:text-red-600"
      >
        Remove
      </button>
    </li>
  );
}

// One hospital's proposals (or the students not placed yet, when `site` is
// null), with its supervisor and the Post all button.
export function GroupCard({
  batchId,
  site,
  rows,
  siteOptions,
  supervisorOptions,
}: {
  batchId: string;
  site: Group | null;
  rows: ProposalRowData[];
  siteOptions: SiteOption[];
  supervisorOptions: Option[];
}) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const router = useRouter();

  const show = (r: PostResult) => {
    if (r.needsAcknowledgement) {
      setConfirming(true);
      setMessage(null);
    } else if (r.error) {
      setMessage({ tone: "error", text: r.error });
    } else if (r.posted !== undefined) {
      setConfirming(false);
      // The card disappears once its hospital is fully posted, so the result
      // is also shown at the top of the page.
      router.replace(`?posted=${r.posted}&emailFailed=${r.emailFailed ?? 0}&letters=${r.letters ?? 0}&letterEmailFailed=${r.letterEmailFailed ?? 0}`, { scroll: false });
      setMessage({
        tone: "ok",
        text: `Posted ${r.posted} placement${r.posted === 1 ? "" : "s"}.${r.emailFailed ? ` ${r.emailFailed} email${r.emailFailed === 1 ? "" : "s"} couldn't be sent; those students still see it in Praxxt.` : " Students have been emailed."}${r.letters ? ` ${r.letters === 1 ? "A placement letter was" : `${r.letters} placement letters were`} made${r.letterEmailFailed ? ", but the supervisor's copy couldn't be emailed; download it below" : " and the supervisor emailed their copy"}.` : ""}${r.letterProblem ? ` Letter not made: ${r.letterProblem}` : ""}`,
      });
    } else {
      setMessage(null);
    }
  };
  const postAll = (acknowledged: boolean) => start(async () => show(await postProposals(batchId, site!.id, { acknowledged })));

  const over = site && site.limit !== null && site.used > site.limit;
  const warnings = site ? rows.filter((r) => r.missingDocs.length > 0).length : 0;

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">
            {site ? site.name : "Not placed yet"} <span className="font-normal text-gray-500">· {rows.length}</span>
          </h2>
          {site ? (
            <p className={`text-xs ${over ? "font-medium text-red-600" : "text-gray-500"}`}>
              {site.limit === null ? "No capacity limit set" : `${site.used} of ${site.limit} places used${over ? " — over capacity" : ""}`}
              {site.contractIssue && <span className="ml-2 text-amber-700">· Agreement expired or expiring</span>}
            </p>
          ) : (
            <p className="text-xs text-gray-500">Every choice was full, or no choices were given. Choose a hospital for each.</p>
          )}
        </div>
        {site && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Clinical supervisor at ${site.name}`}
              value={site.supervisorId}
              disabled={pending}
              onChange={(e) => e.target.value && start(async () => show(await setGroupSupervisor(batchId, site.id, e.target.value)))}
              className="rounded-md border border-gray-300 px-2 py-1.5 text-xs"
            >
              {site.supervisorId === "" && <option value="">Choose supervisor…</option>}
              {supervisorOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  Supervisor: {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={pending || !site.supervisorId}
              onClick={() => postAll(false)}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              {pending ? "Working…" : `Post all ${rows.length}`}
            </button>
          </div>
        )}
      </header>

      {confirming && site && (
        <div className="flex flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <span className="flex-1">
            {warnings > 0 && `${warnings} student${warnings === 1 ? " is" : "s are"} missing required documents (they can't log cases until they upload them). `}
            {site.contractIssue && `${site.name}'s agreement has expired or is expiring. `}
            Post anyway?
          </span>
          <button type="button" disabled={pending} onClick={() => postAll(true)} className="rounded-md bg-amber-600 px-3 py-1.5 font-medium text-white">
            Post anyway
          </button>
          <button type="button" onClick={() => setConfirming(false)} className="text-amber-800 underline">
            Cancel
          </button>
        </div>
      )}
      {message && (
        <p className={`border-b px-4 py-2 text-xs ${message.tone === "ok" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"}`}>
          {message.text}
        </p>
      )}

      <ul className="divide-y divide-gray-100">
        {rows.map((row) => (
          <ProposalRow key={row.id} batchId={batchId} group={site} row={row} siteOptions={siteOptions} onResult={show} />
        ))}
      </ul>
    </section>
  );
}

export function RemovedList({ rows }: { rows: { id: string; studentName: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-gray-900">Removed from this batch ({rows.length})</h2>
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between px-4 py-2 text-sm text-gray-600">
            {r.studentName}
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => void (await setProposalRemoved(r.id, false)))}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              Put back
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
