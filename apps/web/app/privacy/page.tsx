import type { Metadata } from 'next';
import { COMPANY, COMPANY_DETAILS, LegalPage, SUPPORT_EMAIL, type LegalSection } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Privacy policy', alternates: { canonical: '/privacy' } };

const sections: LegalSection[] = [
  {
    id: 'who',
    h: 'Who we are',
    body: (
      <p>EVShare is run by {COMPANY_DETAILS}. {COMPANY} is the data controller for the personal information described here. You can contact us about privacy at {SUPPORT_EMAIL}, or write to us at our registered office.</p>
    ),
  },
  {
    id: 'collect',
    h: 'What we collect',
    body: (
      <>
        <p><strong>Information you give us:</strong></p>
        <ul>
          <li>Account details: your name, email address, phone number and password (stored only in scrambled form).</li>
          <li>Vehicle details: registration, make, model and battery size. We may look up your registration with the DVLA to fill these in.</li>
          <li>Host details: your charger’s address, photos, pricing, availability and access instructions.</li>
          <li>Booking content: messages, reviews, dashboard photos taken at the start and end of a session, and details of any query.</li>
          <li>Community map: the postcode you add, if you choose to add yourself.</li>
          <li>Payout and identity details for hosts, which are collected and checked by our payment partner.</li>
        </ul>
        <p><strong>Information collected when you use EVShare:</strong></p>
        <ul>
          <li>Location: when you search near you, and when you check in at a charger, to confirm you are there. The app asks for your permission first.</li>
          <li>Booking and payment records: what you booked, when, the energy used and the amounts paid.</li>
          <li>Smart charger data: if a host connects a smart charger, its status and meter readings.</li>
          <li>Device and usage information: your device type, app version, push notification token, and technical logs that help us keep EVShare secure and working.</li>
        </ul>
        <p>Card details are entered with, and held by, our payment partner DPayments. EVShare does not store your full card number.</p>
      </>
    ),
  },
  {
    id: 'use',
    h: 'How we use it, and why we are allowed to',
    body: (
      <>
        <ul>
          <li><strong>To run bookings and payments</strong>: creating your account, matching hosts and drivers, taking payments, paying hosts and sending booking messages. We need to do this to provide the service you asked for (our contract with you).</li>
          <li><strong>To keep EVShare safe</strong>: checking check-ins, preventing fraud, resolving queries and enforcing our terms. This is in our legitimate interest, and yours, in a safe marketplace.</li>
          <li><strong>To meet legal duties</strong>: keeping financial records for tax and accounting, and responding to lawful requests.</li>
          <li><strong>To improve EVShare</strong>: understanding how features are used and fixing problems. This is in our legitimate interests.</li>
          <li><strong>To send you news and offers</strong>: only if you agree, and you can stop at any time.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'share',
    h: 'Who we share it with',
    body: (
      <>
        <p><strong>Other users:</strong> hosts and drivers see each other’s first name, photo and rating. A driver sees the charger’s exact address only once a booking is confirmed. A host sees the driver’s vehicle details for their booking. The community map shows only an approximate area, never names or postcodes.</p>
        <p><strong>Service providers</strong> who process information for us under contract:</p>
        <ul>
          <li>DPayments: card payments and host payouts.</li>
          <li>Our hosting provider: running our servers and storing data.</li>
          <li>Google (Maps and Firebase Cloud Messaging) and Expo: maps and push notifications.</li>
          <li>Twilio and our email provider: text messages and emails.</li>
          <li>postcodes.io and the DVLA: postcode and vehicle registration lookups.</li>
          <li>Error monitoring, where enabled: to find and fix faults.</li>
        </ul>
        <p>We may also share information where the law requires it, to protect people’s safety, or if EVShare’s business is sold or reorganised. We do not sell your personal information.</p>
      </>
    ),
  },
  {
    id: 'transfers',
    h: 'International transfers',
    body: <p>Some of our providers, such as Google, Twilio and Expo, may process information outside the UK, including in the United States. Where they do, we rely on UK adequacy regulations or the UK’s approved contract terms (such as the International Data Transfer Addendum) to protect it.</p>,
  },
  {
    id: 'retention',
    h: 'How long we keep it',
    body: (
      <>
        <ul>
          <li>Account and listing details: while your account is open.</li>
          <li>Booking photos and messages: for 2 years after the booking, so we can deal with queries and claims, then deleted automatically.</li>
          <li>Payment and booking records: for 6 years after the end of the financial year they relate to, to meet tax and accounting rules.</li>
          <li>Community map entries: until you remove yourself or close your account.</li>
        </ul>
        <p>When you close your account, we remove your name, contact details and photo straight away. Records we must keep by law are kept separately and then deleted.</p>
      </>
    ),
  },
  {
    id: 'rights',
    h: 'Your rights',
    body: (
      <>
        <p>Under UK data protection law you can ask to see the information we hold about you, have it corrected or deleted, restrict or object to how we use it, and receive a copy to take elsewhere. Where we rely on your consent, you can withdraw it at any time.</p>
        <p>To make a request, email {SUPPORT_EMAIL}. We will reply within one month. You can delete your account yourself in the app, or on the website at charger.dbsgroup.io/account/delete.</p>
        <p>If you are unhappy with how we have handled your information, please tell us first. You also have the right to complain to the Information Commissioner’s Office (ico.org.uk).</p>
      </>
    ),
  },
  {
    id: 'cookies',
    h: 'Cookies and similar technology',
    body: <p>The EVShare website stores small pieces of information in your browser to keep you signed in and remember your settings. We do not use advertising cookies. Google Maps, which shows our maps, may set its own cookies when a map loads.</p>,
  },
  {
    id: 'security',
    h: 'Security',
    body: <p>We use encryption for information sent to and from EVShare, store passwords only in scrambled form, limit who in our team can access personal information, and monitor our systems for misuse. Smart chargers connect over an encrypted connection with their own password.</p>,
  },
  {
    id: 'children',
    h: 'Children',
    body: <p>EVShare is for adults aged 18 and over. We do not knowingly collect information about children.</p>,
  },
  {
    id: 'changes',
    h: 'Changes to this policy',
    body: <p>We will update this policy when how we use information changes, and tell you about important changes in the app or by email.</p>,
  },
];

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="30 November 2026"
      intro={<p>This policy explains what personal information EVShare collects, how we use it, who we share it with and the choices you have.</p>}
      sections={sections}
    />
  );
}
