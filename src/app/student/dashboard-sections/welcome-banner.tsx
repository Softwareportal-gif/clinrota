// Top of the student dashboard: a greeting and, when something is waiting,
// the single most useful next step (see computeNudge on the dashboard).
export function WelcomeBanner({ name, nudge }: { name: string; nudge: string | null }) {
  const firstName = name.split(" ")[0];

  return (
    <div
      className="rounded-2xl px-8 py-7"
      style={{ background: "radial-gradient(ellipse at 100% 0%, rgba(63,208,201,.35), transparent 55%), linear-gradient(120deg, #5A3BF0, #2546C8 60%, #1E2F8F)" }}
    >
      <h1 className="text-xl font-bold text-white sm:text-2xl">Welcome back, {firstName}</h1>
      <p className="mt-1 text-sm" style={{ color: "#DCD8FF" }}>
        {nudge ?? "You're all caught up."}
      </p>
    </div>
  );
}
