import PublicShell from '@/components/PublicShell';
import VerifyReceiptPage from '../VerifyReceiptPage';

// The receipt QR code lands here (/verify/RCT-…); the shared component reads
// the receiptNo param and verifies immediately.
export default function VerifyReceiptRoute() {
    return (
        <PublicShell>
            <VerifyReceiptPage />
        </PublicShell>
    );
}
