import type { Metadata } from 'next';
import { getBranding } from '@/lib/branding';
// Metadata lives here because the page itself is a client component.
export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();

  return {
    title: 'Register',
    description: `Create your ${brand.name} member account.`,
    alternates: { canonical: '/register' },
  };
}

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
