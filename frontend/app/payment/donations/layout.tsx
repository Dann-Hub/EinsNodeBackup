// Metadata lives here because the page itself is a client component.
export const metadata = {
  title: 'Donate',
  description:
    'Support the Ghana Engineering Students’ Association at UENR with a secure online donation.',
  alternates: { canonical: '/payment/donations' },
};

export default function DonationsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
