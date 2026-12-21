export function VerifyShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#F8F7FF] px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-xl space-y-6">
        <p className="text-sm font-bold tracking-wide text-[#5A3BF0]">Praxxt · Letter check</p>
        {children}
      </div>
    </main>
  );
}

export function CodeForm({ defaultValue }: { defaultValue?: string }) {
  return (
    <form action="/verify" method="get" className="flex gap-2">
      <input
        name="code"
        defaultValue={defaultValue}
        placeholder="PX-7K3M-Q9DZ"
        aria-label="Verification code"
        autoComplete="off"
        className="flex-1 rounded-lg border border-[#DAD8EA] bg-white px-3 py-2 font-mono text-sm uppercase"
      />
      <button type="submit" className="rounded-lg bg-[#5A3BF0] px-4 py-2 text-sm font-semibold text-white hover:bg-[#4A2FD0]">
        Check
      </button>
    </form>
  );
}
