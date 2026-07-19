import { redirect } from 'next/navigation';

// Legacy path — the verifier lives at /verify (QR codes point at
// /verify/[receiptNo]).
export default function LegacyVerifyReceiptRoute() {
    redirect('/verify');
}
