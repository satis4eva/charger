import { CONNECTOR_LABEL, priceLabel, type ChargerCard } from '@charger/api-client';
import clsx from 'clsx';
import Link from 'next/link';
import { fmtDistance } from '@/lib/format';
import { Stars } from './ui';

export function ChargerListItem({ c, selected, onHover }: { c: ChargerCard; selected?: boolean; onHover?: () => void }) {
  return (
    <Link
      href={`/chargers/${c.id}`}
      onMouseEnter={onHover}
      className={clsx('card flex gap-4 p-3 transition hover:ring-2 hover:ring-brand-200', selected && 'ring-2 ring-brand-500')}
    >
      <div className="h-24 w-28 shrink-0 overflow-hidden rounded-xl bg-brand-50">
        {c.photos[0] && <img src={c.photos[0]} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate font-semibold">{c.title}</p>
          <Stars value={c.ratingAvg} count={c.ratingCount} />
        </div>
        <p className="text-sm text-ink-soft">
          {c.town} · {fmtDistance(c.distanceM)}
        </p>
        <p className="text-sm text-ink-soft">
          {c.powerKw} kW · {CONNECTOR_LABEL[c.connector]}
        </p>
        <div className="mt-1 flex items-center gap-2">
          <span className="font-bold text-brand-800">{priceLabel(c.pricing)}</span>
          {c.instantBook && <span className="chip">⚡ Instant Book</span>}
        </div>
      </div>
    </Link>
  );
}
