// Online-payment fee arithmetic for bills whose feeBearer is MEMBER.
//
// Model: the payer's total is grossed up so that, after Paystack's network
// fee, the association still nets the full configured amount (the principal)
// and the platform keeps its commission:
//
//   total = ceil( principal * (1 + commissionRate) / (1 - NETWORK_RATE) )
//
// At charge time the split is enforced with Paystack's `transaction_charge`
// (the flat amount the main integration keeps, out of which Paystack takes
// its network fee — bearer stays `account`): the subaccount receives exactly
// `total - transaction_charge`, so the platform's share absorbs all rounding.

// Paystack's mobile-money/card rate for Ghana collections.
export const NETWORK_RATE = 0.0195;

const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * The payer-facing total for a principal amount when the member bears fees.
 * `commissionRate` is a fraction (0.05 for a 5% subaccount percentage_charge);
 * bills without a collection subaccount pass 0 — there is no split to fund,
 * only the network fee.
 */
export function grossUpForMemberFees(
  principal: number,
  commissionRate: number,
): number {
  const needed = principal * (1 + commissionRate);
  return Math.ceil((needed / (1 - NETWORK_RATE)) * 100) / 100;
}

/**
 * Effective commission rate of a multi-account bill: each account's slice
 * keeps its own commission economics, so the bill-level rate is the
 * share-weighted average of the accounts' percentageCharge. A single-account
 * bill degenerates to that account's rate.
 */
export function weightedCommissionRate(
  entries: { sharePercent: number; percentageCharge: number }[],
): number {
  return entries.reduce(
    (sum, e) => sum + (e.sharePercent / 100) * (e.percentageCharge / 100),
    0,
  );
}

/**
 * Split of one charge against a member-bears-fees bill: how much of the
 * charged amount is principal (the association's guaranteed cut) and how much
 * is the platform's `transaction_charge`. Partial payments scale
 * proportionally, so part-payments credit the bill at the same ratio as a
 * full payment. `principalTotal`/`grossTotal` describe the whole bill;
 * `chargeAmount` is what this payer is being charged now (≤ grossTotal).
 */
export function splitMemberFeeCharge(
  chargeAmount: number,
  principalTotal: number,
  grossTotal: number,
): { principalShare: number; platformCharge: number } {
  const principalShare = round2(
    (chargeAmount * principalTotal) / grossTotal,
  );
  return {
    principalShare,
    platformCharge: round2(chargeAmount - principalShare),
  };
}
