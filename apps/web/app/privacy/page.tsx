import { LegalPage } from '@/components/LegalPage';

export const metadata = { title: 'Privacy policy' };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <p>The final policy should cover, under UK GDPR: the data controller and ICO registration; what is collected (account details, phone, vehicle registration, location at check-in, dashboard photos, ID check results, payment references, messages); why and on what lawful basis; who it is shared with (payment provider, SMS and email providers, maps); seller earnings reported to HMRC under the digital platform reporting rules; how long data is kept; where it is stored; and people’s rights, including deleting their account from the app.</p>
    </LegalPage>
  );
}
