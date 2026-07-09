import { BadRequestException } from '@nestjs/common';
import { PaymentStatus } from '@prisma/client';
import { PaymentsService } from './payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SettingsService } from '../settings/settings.service';
import { MembersService } from '../members/members.service';
import { DuesConfigService } from '../dues-config/dues-config.service';
import { AcademicYearsService } from '../academic-years/academic-years.service';
import { PaystackService } from './paystack.service';
import { ActiveUserPayload } from '../common/types/active-user.type';
import { CreatePaymentDto } from './dto/create-payment.dto';

describe('PaymentsService', () => {
  let service: PaymentsService;
  let prisma: {
    payment: {
      findMany: jest.Mock;
      count: jest.Mock;
      aggregate: jest.Mock;
      groupBy: jest.Mock;
    };
    billConfiguration: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let tx: {
    billConfiguration: { findFirst: jest.Mock };
    payment: {
      aggregate: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
    };
  };
  let membersService: { findOne: jest.Mock };
  let auditLogs: { createLog: jest.Mock };

  const activeUser = {
    id: 'admin-1',
    email: 'admin@example.com',
  } as ActiveUserPayload;

  const dto = (amount: number): CreatePaymentDto => ({
    memberIdentifier: 'UE123456',
    amount,
    paymentType: 'DUES',
    academicYear: '2025/2026',
    paymentMethod: 'CASH',
  });

  beforeEach(() => {
    tx = {
      billConfiguration: { findFirst: jest.fn() },
      payment: {
        aggregate: jest.fn(),
        count: jest.fn().mockResolvedValue(41),
        create: jest.fn().mockImplementation(({ data }) => ({
          id: 'pay-1',
          ...data,
        })),
      },
    };
    prisma = {
      payment: {
        findMany: jest.fn(),
        count: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null } }),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      billConfiguration: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest
        .fn()
        .mockImplementation((cb: (tx: unknown) => Promise<unknown>) => cb(tx)),
    };
    membersService = {
      findOne: jest.fn().mockResolvedValue({
        id: 'member-1',
        indexNumber: 'UE123456',
        referenceNumber: null,
      }),
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };

    service = new PaymentsService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
      {} as SettingsService,
      membersService as unknown as MembersService,
      {} as DuesConfigService,
      {} as AcademicYearsService,
      {} as PaystackService,
    );
  });

  describe('create', () => {
    it('rejects payments with no billing configuration for the item/year', async () => {
      tx.billConfiguration.findFirst.mockResolvedValue(null);

      await expect(service.create(dto(50), activeUser)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('marks the payment PARTIAL when the running total is below the expected amount', async () => {
      tx.billConfiguration.findFirst.mockResolvedValue({ amount: '100' });
      tx.payment.aggregate.mockResolvedValue({ _sum: { amount: '20' } });

      const payment = await service.create(dto(30), activeUser);

      expect(payment.paymentStatus).toBe(PaymentStatus.PARTIAL);
    });

    it('marks the payment FULL when prior payments plus this one meet the expected amount', async () => {
      tx.billConfiguration.findFirst.mockResolvedValue({ amount: '100' });
      tx.payment.aggregate.mockResolvedValue({ _sum: { amount: '80' } });

      const payment = await service.create(dto(30), activeUser);

      expect(payment.paymentStatus).toBe(PaymentStatus.FULL);
      // Status is computed per member, per item, per academic year.
      expect(tx.payment.aggregate).toHaveBeenCalledWith({
        where: {
          memberId: 'member-1',
          paymentType: 'DUES',
          academicYear: '2025/2026',
        },
        _sum: { amount: true },
      });
    });

    it('handles a first payment with no history (null aggregate)', async () => {
      tx.billConfiguration.findFirst.mockResolvedValue({ amount: '100' });
      tx.payment.aggregate.mockResolvedValue({ _sum: { amount: null } });

      const payment = await service.create(dto(100), activeUser);

      expect(payment.paymentStatus).toBe(PaymentStatus.FULL);
    });

    it('generates a sequential MM-NNNNNN-YYYY receipt number', async () => {
      tx.billConfiguration.findFirst.mockResolvedValue({ amount: '100' });
      tx.payment.aggregate.mockResolvedValue({ _sum: { amount: null } });

      const payment = await service.create(dto(10), activeUser);

      expect(payment.receiptNumber).toMatch(/^\d{2}-000042-\d{4}$/);
    });

    it('stamps the recording user and member on the payment', async () => {
      tx.billConfiguration.findFirst.mockResolvedValue({ amount: '100' });
      tx.payment.aggregate.mockResolvedValue({ _sum: { amount: null } });

      await service.create(dto(10), activeUser);

      const data = tx.payment.create.mock.calls[0][0].data;
      expect(data.memberId).toBe('member-1');
      expect(data.recordedById).toBe('admin-1');
      expect(data.paymentChannel).toBe('OFFLINE');
    });
  });

  describe('findAll', () => {
    beforeEach(() => {
      prisma.payment.findMany.mockResolvedValue([]);
      prisma.payment.count.mockResolvedValue(0);
    });

    it('normalizes the paymentStatus filter to uppercase', async () => {
      await service.findAll({ paymentStatus: 'partial' } as never);

      const where = prisma.payment.findMany.mock.calls[0][0].where;
      expect(where.AND).toContainEqual({ paymentStatus: 'PARTIAL' });
    });

    it('combines search with member and date filters under AND', async () => {
      await service.findAll({
        search: 'UE123',
        academicYear: '2025/2026',
        department: 'CS',
        startDate: '2026-01-01',
      });

      const where = prisma.payment.findMany.mock.calls[0][0].where;
      expect(where.AND).toEqual(
        expect.arrayContaining([
          { academicYear: '2025/2026' },
          expect.objectContaining({ OR: expect.any(Array) }),
          {
            member: {
              department: { contains: 'CS', mode: 'insensitive' },
            },
          },
          { paymentDate: { gte: new Date('2026-01-01') } },
        ]),
      );
    });

    it('returns an empty where clause when no filters are set', async () => {
      await service.findAll({});

      expect(prisma.payment.findMany.mock.calls[0][0].where).toEqual({});
    });

    it('returns pagination metadata', async () => {
      prisma.payment.count.mockResolvedValue(55);

      const result = await service.findAll({ page: 3, limit: 10 });

      const args = prisma.payment.findMany.mock.calls[0][0];
      expect(args.skip).toBe(20);
      expect(args.take).toBe(10);
      expect(result.meta).toEqual({
        total: 55,
        page: 3,
        limit: 10,
        totalPages: 6,
      });
    });
  });

  describe('getSummary', () => {
    beforeEach(() => {
      prisma.payment.count.mockResolvedValue(0);
    });

    it('queries all-time (no where clause) when no date range is given', async () => {
      await service.getSummary();

      expect(prisma.payment.count).toHaveBeenCalledWith({ where: {} });
      expect(prisma.payment.aggregate).toHaveBeenNthCalledWith(1, {
        where: {},
        _sum: { amount: true },
      });
      expect(prisma.payment.groupBy).toHaveBeenCalledWith({
        by: ['paymentType'],
        where: {},
        _sum: { amount: true },
      });
    });

    it('scopes totalPayments/totalRevenue/typeBreakdown to the given range without touching the academic-year aggregate', async () => {
      await service.getSummary('2026-01-01', '2026-03-31');

      const expectedWhere = {
        paymentDate: {
          gte: new Date('2026-01-01'),
          lte: new Date('2026-03-31'),
        },
      };

      expect(prisma.payment.count).toHaveBeenCalledWith({
        where: expectedWhere,
      });
      expect(prisma.payment.aggregate).toHaveBeenNthCalledWith(1, {
        where: expectedWhere,
        _sum: { amount: true },
      });
      expect(prisma.payment.groupBy).toHaveBeenCalledWith({
        by: ['paymentType'],
        where: expectedWhere,
        _sum: { amount: true },
      });

      // The "Active Session" (academic year) aggregate must remain
      // unaffected by the Range Start/Range End filter.
      const academicYearCall = prisma.payment.aggregate.mock.calls[1][0];
      expect(academicYearCall.where).not.toEqual(expectedWhere);
      expect(academicYearCall.where.paymentDate).toBeDefined();
    });
  });
});
