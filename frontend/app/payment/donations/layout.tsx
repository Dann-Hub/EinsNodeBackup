import type { Metadata } from 'next';
import { getBranding } from '@/lib/branding';

// Metadata lives here because the page itself is a client component.
export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();
  return {
    title: 'Donate',
    description: `Support ${brand.fullName || brand.name} with a secure online donation.`,
    alternates: { canonical: '/payment/donations' },
  };
}

export default function DonationsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
