// Metadata lives here because the page itself is a client component.
// /verify is disallowed in robots.ts (receipt numbers are an unbounded URL
// space), so noindex instead of a canonical.
export const metadata = {
  title: 'Verify Receipt',
  description:
    'Confirm a GESA-UENR payment receipt is genuine — scan its QR code, enter the receipt number, or check a member’s payment status.',
  robots: { index: false },
};

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
