import type { Metadata } from 'next';
import { CommunityMap } from '@/components/CommunityMap';

export const metadata: Metadata = {
  title: 'Community map: EV hosts and drivers near you',
  description: 'See EVShare hosts sharing home chargers and drivers looking for charging across the UK. Add yourself, or list your charger where drivers need it.',
  alternates: { canonical: '/community-map' },
};

export default function CommunityMapPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-extrabold md:text-4xl">Community map</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">
        Hosts sharing their home chargers, and drivers looking for somewhere to charge. Find a host near you, or if you have a charger, see where drivers need one.
      </p>
      <div className="mt-6"><CommunityMap /></div>
    </div>
  );
}
