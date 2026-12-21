"use client";

import { useState, useTransition } from "react";
import {
  addPreference,
  removePreference,
  movePreference,
  submitPreferences,
  type ActionResult,
} from "../preferences/actions";
import { INK, ACCENT, TEXT_SECONDARY, BORDER } from "./colors";
import type { PreferenceStudentStatus } from "@/lib/preference-cycle";

type ShortlistItem = { id: string; clinicalSiteId: string; siteName: string; location: string | null; rank: number };
type AvailableSite = { id: string; name: string; location: string | null };

function IconButton({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-7 w-7 items-center justify-center rounded-md disabled:opacity-30 ${danger ? "hover:bg-red-50" : "hover:bg-gray-100"}`}
      style={{ color: danger ? "#B23B2E" : TEXT_SECONDARY }}
    >
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

// Where the student ranks hospitals for their level's placement period, and
// then follows it: submitted, closed, waiting for the coordinator to post.
export function RotationPreferencesSection({
  cycleId,
  status,
  periodLabel,
  minSelections,
  maxSelections,
  deadlineLabel,
  submittedAtLabel,
  shortlist,
  availableSites,
  showHeading = true,
}: {
  cycleId: string | null;
  status: PreferenceStudentStatus;
  // e.g. "Level 300 · 1 Mar 2027 – 30 Apr 2027"
  periodLabel: string | null;
  minSelections: number;
  maxSelections: number;
  deadlineLabel: string | null;
  submittedAtLabel: string | null;
  shortlist: ShortlistItem[];
  availableSites: AvailableSite[];
  showHeading?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<ActionResult>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result?.error) setError(result.error);
    });
  }

  if (status === "NO_CYCLE") return null;

  const canEdit = status === "DRAFT" && !!cycleId;
  const canSubmit = canEdit && shortlist.length >= minSelections;
  const percent = maxSelections === 0 ? 0 : Math.min(100, (shortlist.length / maxSelections) * 100);
  const howMany = minSelections === maxSelections ? `${minSelections}` : `${minSelections} to ${maxSelections}`;

  const pill =
    status === "DRAFT"
      ? { text: deadlineLabel ? `Due ${deadlineLabel}` : "Open", bg: "#EFECFF", color: ACCENT }
      : status === "SUBMITTED"
        ? { text: "Submitted", bg: "#E4F3EA", color: "#1F6B3D" }
        : { text: "Closed", bg: "#F1F0F8", color: TEXT_SECONDARY };

  const message =
    status === "DRAFT"
      ? `Rank ${howMany} hospitals in the order you'd prefer them, then submit${deadlineLabel ? ` by ${deadlineLabel}` : ""}.`
      : status === "SUBMITTED"
        ? `You submitted your choices on ${submittedAtLabel}. Your coordinator posts placements after choices close, and you will be notified when yours is posted.`
        : submittedAtLabel
          ? "Choices have closed and your coordinator is arranging placements. You will be notified when yours is posted."
          : "Choices closed before you submitted. Your coordinator will still place you; message them if you have a preference.";

  return (
    <section className="rounded-2xl bg-white p-6" style={{ border: `1px solid ${BORDER}` }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {showHeading && (
            <h2 className="text-base font-bold" style={{ color: INK }}>
              Choose your placement
            </h2>
          )}
          {periodLabel && (
            <p className="mt-0.5 text-sm font-medium" style={{ color: INK }}>
              {periodLabel}
            </p>
          )}
        </div>
        <span className="rounded-full px-3 py-1 text-xs font-semibold" style={{ background: pill.bg, color: pill.color }}>
          {pill.text}
        </span>
      </div>

      <p className="mt-2 text-sm" style={{ color: TEXT_SECONDARY }}>
        {message}
      </p>

      <div className={`mt-5 grid gap-6 ${canEdit ? "sm:grid-cols-2" : ""}`}>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: TEXT_SECONDARY }}>
            Your choices
          </h3>
          {shortlist.length === 0 ? (
            <p className="mt-3 text-sm" style={{ color: TEXT_SECONDARY }}>
              {canEdit ? "None yet. Add hospitals from the list." : "No hospitals were chosen."}
            </p>
          ) : (
            <ol className="mt-3 space-y-2">
              {shortlist.map((item, i) => (
                <li key={item.id} className="flex items-center gap-3 rounded-xl px-3 py-2" style={{ border: `1px solid ${BORDER}` }}>
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: INK }}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold" style={{ color: INK }}>{item.siteName}</p>
                    {item.location && <p className="truncate text-xs" style={{ color: TEXT_SECONDARY }}>{item.location}</p>}
                  </div>
                  {canEdit && (
                    <div className="flex shrink-0 items-center">
                      <IconButton label="Move up" disabled={isPending || i === 0} onClick={() => run(() => movePreference(item.id, "up"))}>
                        <path d="m5 12.5 5-5 5 5" />
                      </IconButton>
                      <IconButton
                        label="Move down"
                        disabled={isPending || i === shortlist.length - 1}
                        onClick={() => run(() => movePreference(item.id, "down"))}
                      >
                        <path d="m5 7.5 5 5 5-5" />
                      </IconButton>
                      <IconButton label="Remove" danger disabled={isPending} onClick={() => run(() => removePreference(item.id))}>
                        <path d="M6 6l8 8M14 6l-8 8" />
                      </IconButton>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}

          {canEdit && (
            <>
              <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full" style={{ background: "#E8E6F4" }}>
                <div className="h-full rounded-full" style={{ width: `${percent}%`, background: ACCENT }} />
              </div>
              <p className="mt-1.5 text-xs" style={{ color: TEXT_SECONDARY }}>
                {shortlist.length} of {maxSelections} chosen
              </p>
              <button
                type="button"
                disabled={isPending || !canSubmit}
                onClick={() => cycleId && run(() => submitPreferences(cycleId))}
                className="mt-4 rounded-md px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
                style={{ backgroundColor: ACCENT }}
              >
                Submit choices
              </button>
            </>
          )}
          {error && <p className="mt-2 text-xs" style={{ color: "#B23B2E" }}>{error}</p>}
        </div>

        {canEdit && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: TEXT_SECONDARY }}>
              Hospitals
            </h3>
            {availableSites.length === 0 ? (
              <p className="mt-3 text-sm" style={{ color: TEXT_SECONDARY }}>
                {shortlist.length >= maxSelections ? "You've reached the most you can choose. Remove one to add another." : "No more hospitals to add."}
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {availableSites.map((site) => (
                  <li key={site.id} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2" style={{ border: `1px solid ${BORDER}` }}>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold" style={{ color: INK }}>{site.name}</p>
                      {site.location && <p className="truncate text-xs" style={{ color: TEXT_SECONDARY }}>{site.location}</p>}
                    </div>
                    <button
                      type="button"
                      disabled={isPending || shortlist.length >= maxSelections}
                      onClick={() => cycleId && run(() => addPreference(cycleId, site.id, undefined, new FormData()))}
                      className="shrink-0 rounded-md px-3 py-1 text-xs font-semibold hover:bg-gray-50 disabled:opacity-30"
                      style={{ border: `1px solid ${BORDER}`, color: INK }}
                    >
                      Add
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
