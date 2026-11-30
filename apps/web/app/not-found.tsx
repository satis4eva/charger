import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-sm font-semibold text-brand-700">404</p>
      <h1 className="mt-2 text-3xl font-extrabold">We couldn’t find that page</h1>
      <p className="mt-3 text-ink-soft">The link may be old, or the page may have moved.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <Link href="/find" className="btn-primary">Find a charger</Link>
        <Link href="/host" className="btn-secondary">Host dashboard</Link>
        <Link href="/" className="btn-secondary">Home</Link>
      </div>
    </div>
  );
}
