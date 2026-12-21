"use client";

import { useTransition } from "react";
import { switchProgramme } from "./actions";

export function ProgrammeSwitch({ current, programmes }: { current: string; programmes: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <label className="block">
      <span className="sr-only">Programme</span>
      <select
        value={current}
        disabled={pending}
        onChange={(e) => {
          const id = e.target.value;
          start(() => switchProgramme(id));
        }}
        className="w-full rounded-md border border-white/20 bg-white/10 px-2 py-1.5 text-[13px] text-white disabled:opacity-60 [&>option]:text-gray-900"
      >
        {programmes.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}
