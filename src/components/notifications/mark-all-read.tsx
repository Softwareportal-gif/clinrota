"use client";

import { useTransition } from "react";
import { markAllNotificationsRead } from "./actions";

export function MarkAllRead() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => markAllNotificationsRead())}
      className="text-sm font-medium text-blue-600 hover:underline disabled:opacity-50"
    >
      {pending ? "Marking…" : "Mark all as read"}
    </button>
  );
}
