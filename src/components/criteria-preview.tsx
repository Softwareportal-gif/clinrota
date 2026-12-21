import type { RubricDefinition } from "@/lib/discipline-template";

// Read-only view of a rubric: its scale and every graded item, by section.
export function CriteriaPreview({ rubric }: { rubric: RubricDefinition }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Rating scale</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {rubric.scaleLevels.map((l) => (
            <span key={l.value} className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs text-gray-700">
              <span className="font-semibold">{l.value}</span> {l.label}
            </span>
          ))}
          {rubric.notAssessedLabel && (
            <span className="rounded-md border border-dashed border-gray-300 px-2 py-0.5 text-xs text-gray-500">{rubric.notAssessedLabel}</span>
          )}
        </div>
      </div>
      {rubric.dimensions.map((d) => (
        <div key={d.key}>
          <p className="text-sm font-semibold text-gray-900">
            {d.label}
            {d.weight !== undefined && <span className="ml-1.5 font-normal text-gray-500">{d.weight}%</span>}
          </p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-gray-700">
            {d.subDimensions.map((s) => (
              <li key={s.key}>
                {s.label}
                {s.description && <span className="block text-xs text-gray-500">{s.description}</span>}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
