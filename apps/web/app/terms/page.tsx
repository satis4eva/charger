import { LegalPage } from '@/components/LegalPage';

export const metadata = { title: 'Terms' };

export default function Terms() {
  return (
    <LegalPage title="Terms of service">
      <p>The final terms should cover: who the contract is with (Charger as a marketplace connecting hosts and drivers); booking, pricing, holds and payment; the platform’s fees; cancellation and no-show charges; overstay fees; queries and refunds; host responsibilities (safe installation, permission to share, accurate listings, electricity resale rules); driver responsibilities (care of property, leaving on time); reviews and content; liability and insurance; suspension; and governing law (England and Wales).</p>
    </LegalPage>
  );
}
