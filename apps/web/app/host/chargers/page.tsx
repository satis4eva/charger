import { redirect } from 'next/navigation';

/** Hosts' chargers are listed on the host dashboard. */
export default function HostChargersIndex() {
  redirect('/host');
}
