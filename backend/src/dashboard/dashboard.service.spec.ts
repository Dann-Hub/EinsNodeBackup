import { DashboardService } from './dashboard.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let prisma: {
    payment: { findMany: jest.Mock; count: jest.Mock };
    member: { findMany: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      payment: { findMany: jest.fn(), count: jest.fn() },
      member: { findMany: jest.fn() },
    };
    service = new DashboardService(prisma as unknown as PrismaService);
  });

  describe('getRevenueByMonth', () => {
    it('sums payment amounts into their calendar month buckets', async () => {
      prisma.payment.findMany.mockResolvedValue([
        { amount: '100', paymentDate: new Date(2026, 0, 15) }, // Jan
        { amount: '50.5', paymentDate: new Date(2026, 0, 20) }, // Jan
        { amount: '25', paymentDate: new Date(2026, 6, 1) }, // Jul
      ]);

      const result = await service.getRevenueByMonth();

      expect(result).toHaveLength(12);
      expect(result[0]).toEqual({ month: 'Jan', revenue: 150.5 });
      expect(result[6]).toEqual({ month: 'Jul', revenue: 25 });
      expect(result[11]).toEqual({ month: 'Dec', revenue: 0 });
    });
  });

  describe('getMemberGrowth', () => {
    it('counts member signups per month', async () => {
      prisma.member.findMany.mockResolvedValue([
        { createdAt: new Date(2026, 8, 1) }, // Sep
        { createdAt: new Date(2026, 8, 12) }, // Sep
        { createdAt: new Date(2026, 1, 3) }, // Feb
      ]);

      const result = await service.getMemberGrowth();

      expect(result[8]).toEqual({ month: 'Sep', members: 2 });
      expect(result[1]).toEqual({ month: 'Feb', members: 1 });
      expect(result[0]).toEqual({ month: 'Jan', members: 0 });
    });
  });

  describe('getPaymentBreakdown', () => {
    it('returns dues vs donation counts', async () => {
      prisma.payment.count
        .mockResolvedValueOnce(7) // DUES
        .mockResolvedValueOnce(3); // DONATION

      const result = await service.getPaymentBreakdown();

      expect(result).toEqual([
        { type: 'DUES', value: 7 },
        { type: 'DONATION', value: 3 },
      ]);
    });
  });
});
