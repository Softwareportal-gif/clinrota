import { formatDate } from "@/lib/format-date";
import {
  averageRating,
  FLAG_LABELS,
  formatPeriod,
  parseRatings,
  UNIT_EVALUATION_ITEMS,
  UNIT_EVALUATION_SCALE,
} from "@/lib/unit-evaluation";

export type UnitEvaluationSummaryItem = {
  id: string;
  unitName: string;
  periodStart: Date;
  periodEnd: Date;
  completedAt: Date | null;
  evaluatorFullName: string | null;
  evaluatorRank: string | null;
  evaluatorPin: string | null;
  evaluatorEmail: string;
  ratings: unknown;
  comments: string | null;
  flags: string[];
  flagsCheckedAt: Date | null;
};

const MAX = UNIT_EVALUATION_SCALE[UNIT_EVALUATION_SCALE.length - 1].value;

// One completed unit evaluation. `detailed` adds what only a coordinator
// needs to check it: the evaluator's email and PIN, and any flags.
export function UnitEvaluationCard({ item, detailed = false }: { item: UnitEvaluationSummaryItem; detailed?: boolean }) {
  const ratings = parseRatings(item.ratings);
  const average = averageRating(ratings);
  const openFlags = item.flagsCheckedAt ? [] : item.flags;

  return (
    <div className="rounded-md border border-gray-200 bg-white p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-gray-900">
            {item.unitName} · {formatPeriod(item.periodStart, item.periodEnd)}
          </p>
          <p className="text-xs text-gray-500">
            {item.evaluatorFullName}
            {item.evaluatorRank ? `, ${item.evaluatorRank}` : ""}
            {item.completedAt ? ` · ${formatDate(item.completedAt)}` : ""}
          </p>
          {detailed && (
            <p className="text-xs text-gray-500">
              {item.evaluatorEmail} · Licence no. {item.evaluatorPin ?? "—"}
            </p>
          )}
        </div>
        {average !== null && (
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
            {average.toFixed(1)} / {MAX}
          </span>
        )}
      </div>

      <ul className="mt-3 grid gap-1 sm:grid-cols-2">
        {UNIT_EVALUATION_ITEMS.map((i) => (
          <li key={i.key} className="flex items-center justify-between gap-2 text-xs">
            <span className="text-gray-600">{i.label}</span>
            <span className="font-medium text-gray-900">{ratings[i.key] ?? "—"}</span>
          </li>
        ))}
      </ul>

      {item.comments && <p className="mt-3 whitespace-pre-wrap text-gray-700">&ldquo;{item.comments}&rdquo;</p>}

      {detailed && openFlags.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
          {openFlags.map((f) => (
            <li key={f} className="flex items-start gap-2">
              <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
              {FLAG_LABELS[f] ?? f}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
