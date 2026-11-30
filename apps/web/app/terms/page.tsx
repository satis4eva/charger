import type { Metadata } from 'next';
import Link from 'next/link';
import { COMPANY, COMPANY_DETAILS, LegalPage, SUPPORT_EMAIL, type LegalSection } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Terms of service', alternates: { canonical: '/terms' } };

const sections: LegalSection[] = [
  {
    id: 'about',
    h: 'About EVShare and these terms',
    body: (
      <>
        <p>EVShare is an online marketplace, run by {COMPANY} (“EVShare”, “we”, “us”), that connects people who own electric vehicle chargers (“hosts”) with drivers who want to use them (“drivers”). It is available at charger.dbsgroup.io and in the EVShare apps.</p>
        <p>{COMPANY_DETAILS}.</p>
        <p>These terms apply whenever you use EVShare. By creating an account or making or accepting a booking, you agree to them. If you don’t agree, please don’t use EVShare.</p>
        <p>EVShare is not a party to the arrangement between a host and a driver for using a charger. We provide the platform, take payments on the host’s behalf through our payment partner, and help resolve problems.</p>
      </>
    ),
  },
  {
    id: 'accounts',
    h: 'Your account',
    body: (
      <>
        <p>You must be at least 18 and able to enter into a contract to use EVShare. You must give accurate information and keep it up to date.</p>
        <p>Keep your login details safe. You are responsible for what happens on your account unless it was caused by our failure to keep it secure. Tell us straight away at {SUPPORT_EMAIL} if you think someone else has used it.</p>
        <p>You can close your account at any time from your account settings. Bookings that are already in progress, and any money owed, still need to be settled.</p>
      </>
    ),
  },
  {
    id: 'bookings',
    h: 'Bookings',
    body: (
      <>
        <p>Hosts set when their charger is available and how it is priced (per kWh, per hour or a flat fee). A booking is made when a driver books a charger with Instant Book, or when a host accepts a driver’s request. Requests that a host doesn’t answer in time expire and nothing is charged.</p>
        <p>The exact address and access instructions are shown once a booking is confirmed. Drivers check in at the charger, either by being within a short distance of it or by scanning its EVShare QR code.</p>
        <p>Hosts and drivers agree to treat each other with respect and to use EVShare’s messages to arrange anything about a booking.</p>
      </>
    ),
  },
  {
    id: 'payments',
    h: 'Prices, fees and payment',
    body: (
      <>
        <p>Before you book, we show the estimated price for the charging, the EVShare booking fee and the total. When you book, we place a hold on your card for the estimate plus a margin of up to 20%. After the session, you are charged only for what you used, and the rest of the hold is released.</p>
        <p>The amount of energy is measured by the charger where a smart charger is connected. Otherwise it is worked out from the battery percentage shown in the dashboard photos at the start and end, and the battery size of your vehicle.</p>
        <p>EVShare charges drivers a booking fee per session and charges hosts a commission on each session. Both are shown in the app and on our <Link href="/help">help page</Link>, and include VAT where it applies. We may change our fees for future bookings; we’ll tell you before a change applies to you.</p>
        <p>Payments are processed by our payment partner, DPayments. Card details are handled by DPayments and are not stored by EVShare.</p>
        <p>Hosts receive their earnings in their EVShare wallet. Earnings become available 24 hours after each session, unless a query is raised, and can then be paid out to the host’s bank account.</p>
      </>
    ),
  },
  {
    id: 'cancellations',
    h: 'Cancellations, no-shows and overstays',
    body: (
      <>
        <p>Drivers can cancel free of charge until 2 hours before the booked start time. After that, 50% of the estimated charging price is charged and paid to the host.</p>
        <p>If a driver hasn’t checked in within 30 minutes of the start time, the booking counts as a late cancellation and the same 50% charge applies.</p>
        <p>If a host cancels a confirmed booking, the driver is not charged anything. Hosts who cancel repeatedly may have their listing paused.</p>
        <p>Drivers must finish charging and move their vehicle by the end of the booking. Where a host has set an overstay fee, it is shown before booking and charged for time spent at the charger after the booking ends.</p>
      </>
    ),
  },
  {
    id: 'queries',
    h: 'Problems, queries and refunds',
    body: (
      <>
        <p>If something goes wrong with a session (for example, the charger didn’t work or the amount looks wrong), raise a query in the app within 24 hours of the session ending. The host’s payment for that session is paused while we look into it.</p>
        <p>We aim to decide within 48 hours, using the booking details, any meter readings and photos, and messages from both sides. We may refund the driver in full or in part. Our decision does not affect any legal rights you have.</p>
      </>
    ),
  },
  {
    id: 'hosts',
    h: 'If you are a host',
    body: (
      <>
        <p>By listing a charger you confirm, and agree to keep making sure, that:</p>
        <ul>
          <li>the charger was installed by a qualified electrician and is safe and in good working order;</li>
          <li>you own the parking space or have permission to let others use it and the charger, including from any landlord, freeholder, managing agent or mortgage lender where needed;</li>
          <li>your home insurance or other insurance covers visitors using your charger and parking, or you accept that risk;</li>
          <li>your listing is accurate, including the location, connector type, power, access instructions and photos;</li>
          <li>drivers can reach the charger safely at the times you have made available.</li>
        </ul>
        <p>You are responsible for meeting the laws and rules that apply to you, including tax on your earnings and any terms of your electricity supply or tariff. We send you a yearly statement of your earnings.</p>
        <p>If you connect a smart charger, you allow EVShare to receive its status and meter readings and to start and stop charging during bookings. Charging you do outside bookings is not billed.</p>
      </>
    ),
  },
  {
    id: 'drivers',
    h: 'If you are a driver',
    body: (
      <>
        <p>You agree to: hold a valid driving licence and insurance for the vehicle you bring; only book chargers compatible with your vehicle; bring your own cable where the listing says one is needed; follow the host’s access and parking instructions; take care of the host’s property; and leave by the end of your booking.</p>
        <p>You are responsible for any damage you or your vehicle cause to the host’s property, other than normal wear and tear.</p>
      </>
    ),
  },
  {
    id: 'conduct',
    h: 'Reviews and what you must not do',
    body: (
      <>
        <p>After each session, hosts and drivers can review each other. Reviews must be honest and about the session. We may remove reviews that are abusive, discriminatory, irrelevant or misleading.</p>
        <p>You must not: use EVShare for anything unlawful; arrange or take payment for bookings outside EVShare; create false listings or accounts; harass, threaten or discriminate against anyone; or interfere with how EVShare works.</p>
      </>
    ),
  },
  {
    id: 'community',
    h: 'Community map and public charge point information',
    body: (
      <>
        <p>If you add yourself to the community map, we show an approximate location (to about 1 km) so hosts can see where drivers need charging. You can remove yourself at any time.</p>
        <p>Information about public charge points comes from Open Charge Map and its data providers. We show it to help you, but cannot guarantee it is accurate or up to date. Always check the charger or its operator before you travel.</p>
      </>
    ),
  },
  {
    id: 'suspension',
    h: 'Suspending or closing accounts',
    body: <p>We may pause a listing, or suspend or close an account, if we reasonably believe someone has broken these terms, put others at risk or acted fraudulently. Where we can, we will tell you why and give you a chance to respond.</p>,
  },
  {
    id: 'liability',
    h: 'Our responsibility to you',
    body: (
      <>
        <p>We provide EVShare with reasonable care and skill. We cannot guarantee that it will always be available or free from errors, or that any particular charger will be available.</p>
        <p>Because EVShare is a marketplace, the host is responsible for their charger and parking space, and the driver for their vehicle and conduct. We are not responsible for loss or damage caused by a host or driver, except where it results from our own failure to meet these terms.</p>
        <p>We are not responsible for losses that were not foreseeable, or for business losses. Nothing in these terms limits our liability for death or personal injury caused by our negligence, for fraud, or for anything else that cannot be limited by law. If you use EVShare as a consumer, you have legal rights that these terms do not affect.</p>
      </>
    ),
  },
  {
    id: 'changes',
    h: 'Changes to these terms',
    body: <p>We may update these terms, for example when we add features or the law changes. We will tell you about important changes before they take effect. If you keep using EVShare after that, the new terms apply.</p>,
  },
  {
    id: 'law',
    h: 'Law and complaints',
    body: (
      <>
        <p>These terms are governed by the law of England and Wales. If you live in Scotland or Northern Ireland, you can also bring proceedings in your local courts.</p>
        <p>If you have a complaint, email {SUPPORT_EMAIL} and we will reply as soon as we can.</p>
      </>
    ),
  },
];

export default function Terms() {
  return (
    <LegalPage
      title="Terms of service"
      updated="30 November 2026"
      intro={<p>These terms explain how EVShare works, what we and you are each responsible for, and what happens if something goes wrong. Please read them before you book or list a charger.</p>}
      sections={sections}
    />
  );
}
