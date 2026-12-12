import { notFound } from 'next/navigation';
import OverlayClient from '../../components/OverlayClient';

const KINDS = ['gold-graph', 'objective-timers', 'networth', 'minimap'];

export const metadata = { title: 'Broadcast overlay', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function OverlayPage({ params, searchParams }) {
  const { kind } = await params;
  const sp = await searchParams;
  if (!KINDS.includes(kind)) notFound();
  const battle = typeof sp.battle === 'string' ? sp.battle : '';
  const token = typeof sp.token === 'string' ? sp.token : '';
  return <OverlayClient kind={kind} battle={battle} token={token} />;
}
