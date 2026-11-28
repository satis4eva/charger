export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">{title}</h1>
      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Placeholder. Replace this page with the final text from your solicitor before launch.
      </div>
      <div className="prose mt-6 space-y-4 text-sm leading-relaxed text-ink-soft">{children}</div>
    </div>
  );
}
