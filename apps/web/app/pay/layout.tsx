import type { Metadata } from 'next';
import { getBranding } from '@/lib/branding';
import PublicShell from '@/components/PublicShell';

// Metadata lives here because the page itself is a client component.
export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();

  return {
    title: 'Pay Dues & Donations',
    description:
      `Pay your ${brand.name} membership dues or make a donation securely online.`,
    alternates: { canonical: '/pay' },
  };
}

export default function PayLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
