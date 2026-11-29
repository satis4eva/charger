import { CONNECTOR_LABEL, speedLabel, type PublicChargerCard } from '@charger/api-client';
import clsx from 'clsx';
import Link from 'next/link';
import { fmtDistance } from '@/lib/format';

export function PublicChargerListItem({ c, selected, onHover }: { c: PublicChargerCard; selected?: boolean; onHover?: () => void }) {
  return (
    <Link
      href={`/charge-point/${c.id}`}
      onMouseEnter={onHover}
      className={clsx('card flex gap-3 p-3 transition hover:ring-2 hover:ring-sky-200', selected && 'ring-2 ring-sky-500')}
    >
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-lg text-sky-700" aria-hidden>⚡</div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate font-semibold">{c.name}</p>
          <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-800">Public</span>
        </div>
        <p className="truncate text-sm text-ink-soft">
          {[c.operator, c.town, fmtDistance(c.distanceM)].filter(Boolean).join(' · ')}
        </p>
        <p className="text-sm text-ink-soft">
          {speedLabel(c.maxPowerKw)}
          {c.connectors.length > 0 && ` · ${c.connectors.map((k) => CONNECTOR_LABEL[k].replace(/ \(.*\)$/, '')).join(', ')}`}
        </p>
      </div>
    </Link>
  );
}
