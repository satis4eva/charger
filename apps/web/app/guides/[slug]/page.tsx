import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { GUIDES, guide } from '@/lib/guides';

export const dynamicParams = false;
export const generateStaticParams = () => GUIDES.map((g) => ({ slug: g.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const g = guide((await params).slug);
  return g ? { title: g.title, description: g.summary, alternates: { canonical: `/guides/${g.slug}` } } : {};
}

/** Renders **bold** inside a guide line. */
function rich(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part));
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const g = guide((await params).slug);
  if (!g) notFound();
  const others = GUIDES.filter((o) => o.slug !== g.slug).slice(0, 3);

  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <nav className="text-sm text-ink-faint"><Link href="/guides" className="hover:text-ink">Guides</Link></nav>
      <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">{g.title}</h1>
      <p className="mt-3 text-lg text-ink-soft">{g.summary}</p>
      {g.sections.map((s) => {
        const bullets = s.p.filter((p) => p.startsWith('- '));
        const paras = s.p.filter((p) => !p.startsWith('- '));
        return (
          <section key={s.h} className="mt-8">
            <h2 className="text-xl font-bold">{s.h}</h2>
            {paras.map((p) => <p key={p} className="mt-3 leading-relaxed text-ink-soft">{rich(p)}</p>)}
            {bullets.length > 0 && (
              <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-ink-soft">
                {bullets.map((b) => <li key={b}>{rich(b.slice(2))}</li>)}
              </ul>
            )}
          </section>
        );
      })}
      <div className="mt-10 flex flex-wrap gap-2">
        <Link href="/find" className="btn-primary">Find a charger near you</Link>
        <Link href="/host" className="btn-secondary">Share your charger</Link>
      </div>
      <aside className="mt-12 border-t border-ink/10 pt-8">
        <h2 className="font-semibold">More guides</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {others.map((o) => <li key={o.slug}><Link href={`/guides/${o.slug}`} className="text-brand-700 hover:underline">{o.title}</Link></li>)}
        </ul>
      </aside>
    </article>
  );
}
