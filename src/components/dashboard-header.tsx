import { BackLink } from "./back-link";
import { SyncStatusIndicator } from "./sync-status-indicator";

// A page's title band, under the PortalShell's top bar (which carries the
// inbox, who's signed in and Sign out). Pages below a portal's top level
// pass `back`, shown above the title as the way up a level.
export function DashboardHeader({
  title,
  userId,
  back,
  description,
  actions,
}: {
  title: string;
  // Only student/supervisor pages pass this — those are the roles with
  // offline-capable writes. Coordinator/admin pages stay online-only and
  // simply don't render the sync indicator by omitting it.
  userId?: string;
  back?: { href: string; label: string };
  description?: string;
  // Buttons for the page's main actions, on the right.
  actions?: React.ReactNode;
}) {
  return (
    <header className="border-b border-gray-200 bg-white px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          {back && <BackLink href={back.href} label={back.label} />}
          <h1 className={`truncate text-[20px] font-semibold tracking-[-0.01em] text-gray-900 ${back ? "mt-1" : ""}`}>{title}</h1>
          {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
        </div>
        {(actions || userId) && (
          <div className="flex shrink-0 items-center gap-3">
            {userId && <SyncStatusIndicator userId={userId} />}
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
