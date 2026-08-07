import type { Metadata } from 'next';
import { getBranding } from '@/lib/branding';
// Metadata lives here because the page itself is a client component.
export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();

  return {
    title: 'Pay Membership Dues',
    description:
      `Pay your ${brand.name} membership dues securely online with mobile money or card.`,
    alternates: { canonical: '/payment/dues' },
  };
}

export default function DuesPaymentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
