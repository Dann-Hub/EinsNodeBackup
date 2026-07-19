import PublicShell from '@/components/PublicShell';

// Metadata lives here because the page itself is a client component.
export const metadata = {
  title: 'Pay Dues & Donations',
  description:
    'Pay your GESA-UENR membership dues or make a donation securely online.',
  alternates: { canonical: '/pay' },
};

export default function PayLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
