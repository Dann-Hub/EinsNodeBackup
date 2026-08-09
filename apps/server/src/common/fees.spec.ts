import {
  NETWORK_RATE,
  grossUpForMemberFees,
  splitMemberFeeCharge,
} from './fees';

describe('member-bears-fees arithmetic', () => {
  it('grosses a 100 GHS bill up to cover 5% commission plus the network fee', () => {
    // 100 * 1.05 / 0.9805 = 107.0882... → ceil to 107.09
    expect(grossUpForMemberFees(100, 0.05)).toBe(107.09);
  });

  it('covers only the network fee when there is no subaccount commission', () => {
    // 50 / 0.9805 = 50.9944... → 51.00
    expect(grossUpForMemberFees(50, 0)).toBe(51);
  });

  it('after Paystack takes its cut, the platform share nets ~the commission', () => {
    const principal = 100;
    const total = grossUpForMemberFees(principal, 0.05);
    const { principalShare, platformCharge } = splitMemberFeeCharge(
      total,
      principal,
      total,
    );
    expect(principalShare).toBe(principal); // seller cut is flat, guaranteed
    const paystackFee = Math.round(total * NETWORK_RATE * 100) / 100;
    const netCommission =
      Math.round((platformCharge - paystackFee) * 100) / 100;
    // Commission absorbs rounding: never less than 5%, at most a pesewa over.
    expect(netCommission).toBeGreaterThanOrEqual(5);
    expect(netCommission).toBeLessThan(5.02);
  });

  it('splits a part-payment proportionally', () => {
    const principal = 100;
    const total = grossUpForMemberFees(principal, 0.05); // 107.09
    const half = splitMemberFeeCharge(53.55, principal, total);
    expect(half.principalShare).toBeCloseTo(50, 1);
    expect(half.principalShare + half.platformCharge).toBeCloseTo(53.55, 2);
  });
});
