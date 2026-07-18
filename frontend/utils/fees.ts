// Frontend mirror of backend/src/common/fees.ts — the arithmetic for bills
// whose fee bearer is MEMBER (the payer covers the platform commission and
// Paystack's network fee on top of the bill amount). The backend's
// payableAmount is authoritative; this exists for live previews in the
// bill form before the bill is saved.

export const NETWORK_RATE = 0.0195;

export interface FeeBreakdown {
    buyerTotal: number;
    networkFee: number;
    sellerGets: number;
    commission: number;
}

// Gross up: the total must cover principal + commission after the network
// fee. The seller's cut is flat and guaranteed; the commission absorbs the
// rounding from ceiling the total to a whole pesewa.
export function calculateMemberFeeSplit(
    principal: number,
    commissionRate: number,
): FeeBreakdown {
    const needed = principal * (1 + commissionRate);
    const buyerTotal = Math.ceil((needed / (1 - NETWORK_RATE)) * 100) / 100;

    const networkFee = Math.round(buyerTotal * NETWORK_RATE * 100) / 100;
    const afterFee = Math.round((buyerTotal - networkFee) * 100) / 100;
    const sellerGets = principal;
    const commission = Math.round((afterFee - sellerGets) * 100) / 100;

    return { buyerTotal, networkFee, sellerGets, commission };
}
