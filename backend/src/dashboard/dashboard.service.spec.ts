import { DashboardService } from './dashboard.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let prisma: {
    payment: { findMany: jest.Mock; count: jest.Mock; aggregate: jest.Mock };
    member: { findMany: jest.Mock; count: jest.Mock };
    academicYear: { findFirst: jest.Mock };
    billConfiguration: { findMany: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      payment: { findMany: jest.fn(), count: jest.fn(), aggregate: jest.fn() },
      member: { findMany: jest.fn(), count: jest.fn() },
      academicYear: { findFirst: jest.fn() },
      billConfiguration: { findMany: jest.fn() },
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

  describe('getBillStatistics', () => {
    it('returns revenue and compliance per active-year bill, scoped to bill levels', async () => {
      prisma.academicYear.findFirst.mockResolvedValue({
        name: '2025/2026',
        isActive: true,
      });
      prisma.billConfiguration.findMany.mockResolvedValue([
        {
          id: 'b1',
          itemName: 'Dues',
          year: '2025/2026',
          amount: '50.00',
          levels: [],
        },
        {
          id: 'b2',
          itemName: 'Shirt',
          year: '2025/2026',
          amount: null,
          levels: ['100'],
        },
      ]);
      prisma.payment.aggregate
        .mockResolvedValueOnce({ _sum: { amount: '400' } }) // Dues total
        .mockResolvedValueOnce({ _sum: { amount: '100' } }) // Dues this month
        .mockResolvedValueOnce({ _sum: { amount: null } }) // Shirt total
        .mockResolvedValueOnce({ _sum: { amount: null } }); // Shirt this month
      prisma.member.count
        .mockResolvedValueOnce(20) // Dues applicable
        .mockResolvedValueOnce(6) // Dues full
        .mockResolvedValueOnce(2) // Dues partial
        .mockResolvedValueOnce(12) // Dues unpaid
        .mockResolvedValueOnce(5) // Shirt applicable
        .mockResolvedValueOnce(0) // Shirt full
        .mockResolvedValueOnce(0) // Shirt partial
        .mockResolvedValueOnce(5); // Shirt unpaid

      const result = await service['getBillStatistics'](new Date(2026, 6, 1));

      expect(prisma.billConfiguration.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { year: '2025/2026' } }),
      );
      expect(result).toEqual([
        {
          id: 'b1',
          itemName: 'Dues',
          year: '2025/2026',
          amount: 50,
          levels: [],
          revenue: 400,
          revenueThisMonth: 100,
          compliance: {
            applicableMembers: 20,
            fullPaidMembers: 6,
            partialPaidMembers: 2,
            unpaidMembers: 12,
          },
        },
        {
          id: 'b2',
          itemName: 'Shirt',
          year: '2025/2026',
          amount: null,
          levels: ['100'],
          revenue: 0,
          revenueThisMonth: 0,
          compliance: {
            applicableMembers: 5,
            fullPaidMembers: 0,
            partialPaidMembers: 0,
            unpaidMembers: 5,
          },
        },
      ]);

      // The level-scoped bill must constrain member counts to its levels
      expect(prisma.member.count).toHaveBeenCalledWith({
        where: { level: { in: ['100'] } },
      });
    });

    it('falls back to isActive bills when no academic year is active', async () => {
      prisma.academicYear.findFirst.mockResolvedValue(null);
      prisma.billConfiguration.findMany.mockResolvedValue([]);

      await expect(service['getBillStatistics'](new Date())).resolves.toEqual(
        [],
      );

      expect(prisma.billConfiguration.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true } }),
      );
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
