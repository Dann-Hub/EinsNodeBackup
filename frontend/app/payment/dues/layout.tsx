// Metadata lives here because the page itself is a client component.
export const metadata = {
  title: 'Pay Membership Dues',
  description:
    'Pay your GESA-UENR membership dues securely online with mobile money or card.',
  alternates: { canonical: '/payment/dues' },
};

export default function DuesPaymentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
