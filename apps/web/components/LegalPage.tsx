import Link from 'next/link';
import type { ReactNode } from 'react';

export const COMPANY = 'Digital Bot Solutions Ltd';
export const COMPANY_DETAILS = 'Digital Bot Solutions Ltd, a company registered in England and Wales (company number 14470283), registered office 434 Alexandra Avenue, Harrow, England, HA2 9TW';
export const SUPPORT_EMAIL = 'support@dbsgroup.io';

export type LegalSection = { id: string; h: string; body: ReactNode };

/** A legal page: title, last-updated date, contents list and numbered sections. */
export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro: ReactNode; sections: LegalSection[] }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-ink-faint">Last updated {updated}</p>
      <div className="mt-6 space-y-3 text-sm leading-relaxed text-ink-soft">{intro}</div>
      <nav className="card mt-8 p-5 text-sm" aria-label="Contents">
        <p className="font-semibold">Contents</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          {sections.map((s) => (
            <li key={s.id}><a href={`#${s.id}`} className="text-brand-700 hover:underline">{s.h}</a></li>
          ))}
        </ol>
      </nav>
      <div className="mt-8 space-y-8">
        {sections.map((s, i) => (
          <section key={s.id} id={s.id} className="scroll-mt-24">
            <h2 className="text-lg font-semibold">{i + 1}. {s.h}</h2>
            <div className="mt-2 space-y-3 text-sm leading-relaxed text-ink-soft [&_li]:ml-5 [&_li]:list-disc [&_a]:text-brand-700 [&_a]:underline">{s.body}</div>
          </section>
        ))}
      </div>
      <p className="mt-12 border-t border-ink/10 pt-6 text-sm text-ink-soft">
        Questions? Email <a href={`mailto:${SUPPORT_EMAIL}`} className="text-brand-700 underline">{SUPPORT_EMAIL}</a>. See also our{' '}
        <Link href="/terms" className="text-brand-700 underline">terms of service</Link> and <Link href="/privacy" className="text-brand-700 underline">privacy policy</Link>.
      </p>
    </div>
  );
}
