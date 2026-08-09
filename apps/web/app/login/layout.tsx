import type { Metadata } from 'next';
import { getBranding } from '@/lib/branding';
// Metadata lives here because the page itself is a client component.
export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();

  return {
    title: 'Login',
    description: `Sign in to the ${brand.name} member portal.`,
    alternates: { canonical: '/login' },
  };
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
