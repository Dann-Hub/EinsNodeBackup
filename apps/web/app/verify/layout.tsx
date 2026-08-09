import type { Metadata } from 'next';
import { getBranding } from '@/lib/branding';
// Metadata lives here because the page itself is a client component.
// /verify is disallowed in robots.ts (receipt numbers are an unbounded URL
// space), so noindex instead of a canonical.
export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();

  return {
    title: 'Verify Receipt',
    description:
      `Confirm a ${brand.name} payment receipt is genuine — scan its QR code, enter the receipt number, or check a member’s payment status.`,
    robots: { index: false },
  };
}

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
