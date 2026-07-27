import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PaymentStatus, Prisma, UserRole } from '@prisma/client';
import { Workbook } from 'exceljs';
import type { Request } from 'express';
import { PaymentsService } from './payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PermissionsService } from '../auth/permissions.service';
import { SettingsService } from '../settings/settings.service';
import { MembersService } from '../members/members.service';
import { DuesConfigService } from '../dues-config/dues-config.service';
import { AcademicYearsService } from '../academic-years/academic-years.service';
import { PaystackService } from './paystack.service';
import { ActiveUserPayload } from '../common/types/active-user.type';
import { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CreatePaymentDto } from './dto/create-payment.dto';

describe('PaymentsService', () => {
  let service: PaymentsService;
  let prisma: {
    payment: {
      findMany: jest.Mock;
      count: jest.Mock;
      aggregate: jest.Mock;
      groupBy: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
    };
    member: { findFirst: jest.Mock };
    user: { findUnique: jest.Mock; findFirst: jest.Mock };
    billConfiguration: { findMany: jest.Mock; findFirst: jest.Mock };
    paymentAccount: { findUnique: jest.Mock };
    $transaction: jest.Mock;
    $queryRaw: jest.Mock;
  };
  let tx: {
    billConfiguration: { findFirst: jest.Mock };
    member: { findFirst: jest.Mock };
    payment: {
      aggregate: jest.Mock;
      create: jest.Mock;
    };
    $queryRaw: jest.Mock;
  };
  let membersService: { findOne: jest.Mock };
  let auditLogs: { createLog: jest.Mock };
  let duesConfigService: { getActive: jest.Mock };
  let paystackService: { verifyTransaction: jest.Mock; initialize: jest.Mock };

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
      member: { findFirst: jest.fn() },
      payment: {
        aggregate: jest.fn(),
        create: jest.fn().mockImplementation(({ data }) => ({
          id: 'pay-1',
          ...data,
        })),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ nextval: BigInt(42) }]),
    };
    prisma = {
      payment: {
        findMany: jest.fn(),
        count: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null } }),
        groupBy: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => ({
          id: 'pay-online-1',
          amount: data.amount,
          receiptNumber: data.receiptNumber,
          transactionId: data.transactionId,
          paymentStatus: data.paymentStatus,
        })),
      },
      member: { findFirst: jest.fn() },
      user: { findUnique: jest.fn(), findFirst: jest.fn() },
      billConfiguration: {
        findMany: jest.fn().mockResolvedValue([]),
        // Default: no priced bill, so recordVerifiedPayment leaves status FULL.
        findFirst: jest.fn().mockResolvedValue(null),
      },
      paymentAccount: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest
        .fn()
        .mockImplementation((cb: (tx: unknown) => Promise<unknown>) => cb(tx)),
      $queryRaw: jest.fn().mockResolvedValue([{ nextval: BigInt(43) }]),
    };
    membersService = {
      findOne: jest.fn().mockResolvedValue({
        id: 'member-1',
        indexNumber: 'UE123456',
        referenceNumber: null,
      }),
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    duesConfigService = {
      getActive: jest.fn().mockResolvedValue({ year: '2025/2026' }),
    };
    paystackService = {
      verifyTransaction: jest.fn(),
      initialize: jest
        .fn()
        .mockResolvedValue({ reference: 'ref-1', access_code: 'ac-1' }),
    };

    service = new PaymentsService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
      {} as SettingsService,
      membersService as unknown as MembersService,
      duesConfigService as unknown as DuesConfigService,
      {} as AcademicYearsService,
      paystackService as unknown as PaystackService,
      {
        getEffectiveAccess: jest
          .fn()
          .mockResolvedValue({ permissions: [], positions: [] }),
        invalidate: jest.fn(),
      } as unknown as PermissionsService,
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
          paymentType: { equals: 'DUES', mode: 'insensitive' },
          academicYear: { equals: '2025/2026', mode: 'insensitive' },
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

    it('generates a receipt number from the atomic sequence, not a row count', async () => {
      tx.billConfiguration.findFirst.mockResolvedValue({ amount: '100' });
      tx.payment.aggregate.mockResolvedValue({ _sum: { amount: null } });

      const payment = await service.create(dto(10), activeUser);

      expect(payment.receiptNumber).toMatch(/^\d{2}-000042-\d{4}-[0-9A-F]{6}$/);
      expect(tx.$queryRaw).toHaveBeenCalled();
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
          { academicYear: { equals: '2025/2026', mode: 'insensitive' } },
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

  describe('findMemberHistoryByIdentifier', () => {
    const memberRecord = {
      id: 'member-1',
      userId: 'user-1',
      indexNumber: 'UE123456',
      referenceNumber: null,
    };

    beforeEach(() => {
      prisma.member.findFirst.mockResolvedValue(memberRecord);
      prisma.payment.findMany.mockResolvedValue([{ id: 'pay-1' }]);
    });

    it('lets an admin view any member’s payment history', async () => {
      const admin = { id: 'admin-1', role: UserRole.ADMIN } as AuthUser;

      const result = await service.findMemberHistoryByIdentifier(
        'UE123456',
        admin,
      );

      expect(prisma.payment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { memberId: 'member-1' } }),
      );
      expect(result).toEqual([{ id: 'pay-1' }]);
    });

    it('lets a member view their own payment history', async () => {
      const owner = { id: 'user-1', role: UserRole.MEMBER } as AuthUser;
      // Ownership resolves through User.memberId, not Member.userId
      prisma.user.findUnique.mockResolvedValue({ memberId: 'member-1' });

      const result = await service.findMemberHistoryByIdentifier(
        'UE123456',
        owner,
      );

      expect(prisma.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'user-1' } }),
      );
      expect(result).toEqual([{ id: 'pay-1' }]);
    });

    it('blocks a member from viewing another member’s payment history', async () => {
      const otherMember = {
        id: 'user-2',
        role: UserRole.MEMBER,
      } as AuthUser;
      prisma.user.findUnique.mockResolvedValue({ memberId: 'member-2' });

      await expect(
        service.findMemberHistoryByIdentifier('UE123456', otherMember),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.payment.findMany).not.toHaveBeenCalled();
    });

    it('blocks a member whose account has no linked member record', async () => {
      const unlinked = { id: 'user-3', role: UserRole.MEMBER } as AuthUser;
      prisma.user.findUnique.mockResolvedValue({ memberId: null });

      await expect(
        service.findMemberHistoryByIdentifier('UE123456', unlinked),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('verifyMemberPayment', () => {
    const memberRecord = {
      id: 'member-1',
      firstName: 'Ama',
      otherNames: null,
      lastName: 'Mensah',
      indexNumber: 'UE123456',
      referenceNumber: null,
    };

    it('reports FULL when payments cover the configured bill amount', async () => {
      prisma.member.findFirst.mockResolvedValue(memberRecord);
      prisma.billConfiguration.findFirst.mockResolvedValue({
        itemName: 'Dues',
        year: '2025/2026',
        amount: 50,
      });
      prisma.payment.findMany.mockResolvedValue([
        {
          receiptNumber: 'RCT-1',
          amount: 30,
          paymentDate: new Date(),
          paymentMethod: 'CASH',
        },
        {
          receiptNumber: 'RCT-2',
          amount: 20,
          paymentDate: new Date(),
          paymentMethod: 'CASH',
        },
      ]);

      const result = await service.verifyMemberPayment(
        'UE123456',
        'dues',
        '2025/2026',
      );

      expect(result).toMatchObject({
        found: true,
        member: 'Ama Mensah',
        identifier: 'UE123456',
        billAmount: 50,
        totalPaid: 50,
        status: 'FULL',
      });
      // Matching must be case-insensitive like payment recording is.
      expect(prisma.payment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            paymentType: { equals: 'dues', mode: 'insensitive' },
          }),
        }),
      );
    });

    it('reports PARTIAL when payments fall short of the bill amount', async () => {
      prisma.member.findFirst.mockResolvedValue(memberRecord);
      prisma.billConfiguration.findFirst.mockResolvedValue({
        itemName: 'Dues',
        year: '2025/2026',
        amount: 50,
      });
      prisma.payment.findMany.mockResolvedValue([
        {
          receiptNumber: 'RCT-1',
          amount: 20,
          paymentDate: new Date(),
          paymentMethod: 'CASH',
        },
      ]);

      const result = await service.verifyMemberPayment(
        'UE123456',
        'Dues',
        '2025/2026',
      );

      expect(result).toMatchObject({ status: 'PARTIAL', totalPaid: 20 });
    });

    it('reports NONE with the bill amount when no payments exist', async () => {
      prisma.member.findFirst.mockResolvedValue(memberRecord);
      prisma.billConfiguration.findFirst.mockResolvedValue({
        itemName: 'Dues',
        year: '2025/2026',
        amount: 50,
      });
      prisma.payment.findMany.mockResolvedValue([]);

      const result = await service.verifyMemberPayment(
        'UE123456',
        'Dues',
        '2025/2026',
      );

      expect(result).toMatchObject({
        status: 'NONE',
        totalPaid: 0,
        billAmount: 50,
      });
    });

    it('returns found: false for an unknown identifier without touching payments', async () => {
      prisma.member.findFirst.mockResolvedValue(null);

      const result = await service.verifyMemberPayment(
        'NOPE',
        'Dues',
        '2025/2026',
      );

      expect(result).toEqual({ found: false });
      expect(prisma.payment.findMany).not.toHaveBeenCalled();
    });

    it('without a bill, lists only active bills applicable to the member’s level, with paid status', async () => {
      prisma.member.findFirst.mockResolvedValue({
        ...memberRecord,
        level: '200',
      });
      prisma.billConfiguration.findMany.mockResolvedValue([
        {
          id: 'b1',
          itemName: 'Dues',
          year: '2025/2026',
          amount: 50,
          levels: [],
        },
        {
          id: 'b2',
          itemName: 'Fresher Pack',
          year: '2025/2026',
          amount: 30,
          levels: ['100'],
        },
        {
          id: 'b3',
          itemName: 'Final Year Levy',
          year: '2025/2026',
          amount: 20,
          levels: ['400', '200'],
        },
      ]);
      prisma.payment.findMany.mockResolvedValue([
        { paymentType: 'DUES', academicYear: '2025/2026', amount: 50 },
        {
          paymentType: 'Final Year Levy',
          academicYear: '2025/2026',
          amount: 5,
        },
      ]);

      const result = (await service.verifyMemberPayment('UE123456')) as {
        found: boolean;
        member?: string;
        bills?: { id: string; totalPaid: number; status: string }[];
      };

      expect(result).toMatchObject({ found: true, member: 'Ama Mensah' });
      expect(result.bills?.map((b) => b.id)).toEqual(['b1', 'b3']);
      // Paid status rides along, matched case-insensitively.
      expect(result.bills?.[0]).toMatchObject({
        totalPaid: 50,
        status: 'FULL',
      });
      expect(result.bills?.[1]).toMatchObject({
        totalPaid: 5,
        status: 'PARTIAL',
      });
      // The levels targeting itself is not exposed publicly.
      expect(result.bills?.[0]).not.toHaveProperty('levels');
    });

    it('without a bill and no recorded level, lists every active bill', async () => {
      prisma.member.findFirst.mockResolvedValue({
        ...memberRecord,
        level: null,
      });
      prisma.billConfiguration.findMany.mockResolvedValue([
        {
          id: 'b1',
          itemName: 'Dues',
          year: '2025/2026',
          amount: 50,
          levels: [],
        },
        {
          id: 'b2',
          itemName: 'Fresher Pack',
          year: '2025/2026',
          amount: 30,
          levels: ['100'],
        },
      ]);
      prisma.payment.findMany.mockResolvedValue([]);

      const result = (await service.verifyMemberPayment('UE123456')) as {
        bills?: { id: string; status: string }[];
      };

      expect(result.bills?.map((b) => b.id)).toEqual(['b1', 'b2']);
      expect(result.bills?.every((b) => b.status === 'NONE')).toBe(true);
    });
  });

  describe('processBulkUpload', () => {
    const buildWorkbookBuffer = async (rows: unknown[][]) => {
      const workbook = new Workbook();
      const worksheet = workbook.addWorksheet('Payments');
      worksheet.addRow([
        'Identifier',
        'Amount',
        'Type',
        'Method',
        'Reference',
        '',
        'AcademicYear',
      ]);
      rows.forEach((row) => worksheet.addRow(row));
      return Buffer.from(await workbook.xlsx.writeBuffer());
    };

    beforeEach(() => {
      tx.member.findFirst.mockResolvedValue({ id: 'member-1' });
      tx.billConfiguration.findFirst.mockResolvedValue({ amount: '100' });
      tx.payment.aggregate.mockResolvedValue({ _sum: { amount: '0' } });
    });

    it('wraps each row in its own transaction so one bad row cannot poison the rest', async () => {
      const buffer = await buildWorkbookBuffer([
        ['UE-1', 50, 'DUES', 'CASH', '', '', '2025/2026'],
        ['UE-2', 50, 'DUES', 'CASH', '', '', '2025/2026'],
        ['UE-3', 50, 'DUES', 'CASH', '', '', '2025/2026'],
      ]);

      tx.payment.create
        .mockImplementationOnce(({ data }) => ({ id: 'pay-1', ...data }))
        .mockImplementationOnce(() => {
          // Simulates a unique-constraint violation on row 2 (e.g. a
          // receipt collision). Under a shared transaction this would
          // abort the whole batch; each row's own transaction confines
          // the failure to that row.
          throw new Error('Unique constraint failed on receiptNumber');
        })
        .mockImplementationOnce(({ data }) => ({ id: 'pay-3', ...data }));

      const result = await service.processBulkUpload(
        buffer,
        activeUser,
        {} as Request,
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(3);
      expect(result.successful).toBe(2);
      expect(result.failed).toBe(1);
      expect(result.errors[0]).toContain('Row 3');
      expect(result.errors[0]).toContain('Unique constraint failed');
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

  describe('recordVerifiedPayment', () => {
    const paystackTxn = {
      reference: 'PSK_REF_1',
      amount: 5000, // pesewas → GHS 50.00
      channel: 'mobile_money',
      customer: { email: 'payer@example.com' },
      metadata: {
        memberIdentifier: 'UE123456',
        paymentType: 'DUES',
        academicYear: '2025/2026',
        purpose: 'Dues',
        userId: 'u-1',
      },
    };

    beforeEach(() => {
      prisma.member.findFirst.mockResolvedValue({
        id: 'member-1',
        firstName: 'Ama',
        lastName: 'Mensah',
        email: 'payer@example.com',
        user: { id: 'user-1' },
      });
    });

    it('returns the already-recorded payment without creating a duplicate', async () => {
      const existing = { id: 'pay-1', receiptNumber: 'ONL-1', amount: '50' };
      prisma.payment.findUnique.mockResolvedValue(existing);

      const result = await service.recordVerifiedPayment(paystackTxn);

      expect(result).toBe(existing);
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('returns the concurrent winner when the insert loses the transactionId race', async () => {
      const winner = { id: 'pay-2', receiptNumber: 'ONL-2', amount: '50' };
      // Pre-insert check sees nothing; the re-fetch after P2002 sees the winner.
      prisma.payment.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(winner);
      prisma.payment.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: ['transactionId'] },
        }),
      );

      const result = await service.recordVerifiedPayment(paystackTxn);

      expect(result).toBe(winner);
    });

    it('rethrows P2002 errors that are not about the transactionId', async () => {
      prisma.payment.findUnique.mockResolvedValue(null);
      prisma.payment.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: ['receiptNumber'] },
        }),
      );

      await expect(service.recordVerifiedPayment(paystackTxn)).rejects.toThrow(
        'Unique constraint failed',
      );
    });

    it('records a new payment with the Paystack reference as transactionId', async () => {
      const result = await service.recordVerifiedPayment(paystackTxn);

      const data = prisma.payment.create.mock.calls[0][0].data;
      expect(data.transactionId).toBe('PSK_REF_1');
      expect(data.amount).toBe(50);
      expect(data.paymentMethod).toBe('ONLINE');
      expect(result.id).toBe('pay-online-1');
      // Not a split charge — no subaccount lookup, no account link.
      expect(prisma.paymentAccount.findUnique).not.toHaveBeenCalled();
      expect(data.paymentAccount).toBeUndefined();
    });

    it('records an online underpayment as PARTIAL, not the FULL default', async () => {
      // Bill is priced at GHS 100; this charge is GHS 50 with no prior history.
      prisma.billConfiguration.findFirst.mockResolvedValue({ amount: '100' });
      prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: null } });

      await service.recordVerifiedPayment(paystackTxn);

      const data = prisma.payment.create.mock.calls[0][0].data;
      expect(data.paymentStatus).toBe(PaymentStatus.PARTIAL);
    });

    it('records an online payment that clears the balance as FULL', async () => {
      // Bill is GHS 100; GHS 60 already paid + this GHS 50 charge clears it.
      prisma.billConfiguration.findFirst.mockResolvedValue({ amount: '100' });
      prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: '60' } });

      await service.recordVerifiedPayment(paystackTxn);

      const data = prisma.payment.create.mock.calls[0][0].data;
      expect(data.paymentStatus).toBe(PaymentStatus.FULL);
    });

    it('links a split charge to the local account matching its subaccount', async () => {
      prisma.paymentAccount.findUnique.mockResolvedValue({ id: 'acct-1' });

      await service.recordVerifiedPayment({
        ...paystackTxn,
        subaccount: { subaccount_code: 'ACCT_test123' },
      });

      expect(prisma.paymentAccount.findUnique).toHaveBeenCalledWith({
        where: { subaccountCode: 'ACCT_test123' },
        select: { id: true },
      });
      const data = prisma.payment.create.mock.calls[0][0].data;
      expect(data.paymentAccount).toEqual({ connect: { id: 'acct-1' } });
    });

    it('stores the money split from Paystack fees_split (JSON-string form)', async () => {
      prisma.paymentAccount.findUnique.mockResolvedValue({ id: 'acct-1' });

      await service.recordVerifiedPayment({
        ...paystackTxn,
        amount: 12000,
        fees: 234,
        fees_split:
          '{"paystack":234,"integration":3366,"subaccount":8400,"params":{"bearer":""}}',
        subaccount: { subaccount_code: 'ACCT_test123', percentage_charge: 30 },
      });

      const data = prisma.payment.create.mock.calls[0][0].data;
      expect(data.metadata).toEqual({
        split: {
          gatewayFee: 2.34,
          platformShare: 33.66,
          subaccountShare: 84,
          estimated: false,
        },
      });
    });

    it('estimates the split from the subaccount percentage when fees_split is missing', async () => {
      prisma.paymentAccount.findUnique.mockResolvedValue({ id: 'acct-1' });

      await service.recordVerifiedPayment({
        ...paystackTxn,
        amount: 12000,
        fees: 234,
        subaccount: { subaccount_code: 'ACCT_test123', percentage_charge: 30 },
      });

      const data = prisma.payment.create.mock.calls[0][0].data;
      expect(data.metadata).toEqual({
        split: {
          gatewayFee: 2.34,
          // 30% of gross minus the gateway fee Paystack takes from it.
          platformShare: 33.66,
          subaccountShare: 84,
          estimated: true,
        },
      });
    });

    it('still records the payment when the subaccount has no local account', async () => {
      prisma.paymentAccount.findUnique.mockResolvedValue(null);

      const result = await service.recordVerifiedPayment({
        ...paystackTxn,
        subaccount: { subaccount_code: 'ACCT_unknown' },
      });

      expect(result.id).toBe('pay-online-1');
      const data = prisma.payment.create.mock.calls[0][0].data;
      expect(data.paymentAccount).toBeUndefined();
    });
  });

  describe('confirmTransaction', () => {
    const verifiedTxn = {
      reference: 'PSK_REF_1',
      amount: 5000,
      status: 'success',
      channel: 'mobile_money',
      customer: { email: 'payer@example.com' },
      metadata: {
        memberIdentifier: 'UE123456',
        paymentType: 'DUES',
        academicYear: '2025/2026',
        purpose: 'Dues',
        userId: 'u-1',
      },
    };

    it('refuses to record a transaction Paystack does not report as success', async () => {
      paystackService.verifyTransaction.mockResolvedValue({
        ...verifiedTxn,
        status: 'abandoned',
      });

      await expect(service.confirmTransaction('PSK_REF_1')).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('verifies with Paystack and records the payment idempotently', async () => {
      paystackService.verifyTransaction.mockResolvedValue(verifiedTxn);
      const existing = { id: 'pay-1', receiptNumber: 'ONL-1', amount: '50' };
      prisma.payment.findUnique.mockResolvedValue(existing);

      const result = await service.confirmTransaction('PSK_REF_1');

      expect(paystackService.verifyTransaction).toHaveBeenCalledWith(
        'PSK_REF_1',
      );
      // The webhook had already recorded it — no duplicate row, and the
      // caller still gets the receipt number back.
      expect(prisma.payment.create).not.toHaveBeenCalled();
      expect(result).toEqual({
        verified: true,
        reference: 'PSK_REF_1',
        receiptNumber: 'ONL-1',
        amount: 50,
      });
    });
  });

  describe('initializePayment', () => {
    const initDto = (amount: number): CreatePaymentDto => ({
      memberIdentifier: 'UE123456',
      amount,
      paymentType: 'DUES',
      academicYear: '2025/2026',
      paymentMethod: 'ONLINE',
    });

    it('clamps the charge to the outstanding balance instead of rejecting', async () => {
      // Bill is GHS 100 with GHS 60 already paid; the /pay page (which can't
      // see history anonymously) asks for the full 100 — charge only the 40.
      prisma.billConfiguration.findFirst.mockResolvedValue({
        amount: '100',
        itemName: 'DUES',
        year: '2025/2026',
        paymentAccount: null,
      });
      prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: '60' } });

      await service.initializePayment(initDto(100));

      expect(paystackService.initialize).toHaveBeenCalledWith(
        expect.any(String),
        40,
        expect.any(Object),
        undefined,
      );
    });

    it('rejects a payment against a bill that is already settled', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue({
        amount: '100',
        itemName: 'DUES',
        year: '2025/2026',
        paymentAccount: null,
      });
      prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: '100' } });

      await expect(service.initializePayment(initDto(1))).rejects.toThrow(
        BadRequestException,
      );
      expect(paystackService.initialize).not.toHaveBeenCalled();
    });

    it('matches the bill trimmed/case-insensitively so the cap cannot be sidestepped', async () => {
      // A trailing space or casing difference in the client-sent fields must
      // hit the same bill the record-time attachment would — otherwise the
      // cap silently fails open.
      prisma.billConfiguration.findFirst.mockResolvedValue({
        amount: '100',
        itemName: 'DUES',
        year: '2025/2026',
        paymentAccount: null,
      });
      prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: '60' } });

      await service.initializePayment({
        ...initDto(100),
        paymentType: 'dues ',
        academicYear: '2025/2026 ',
      });

      const where = prisma.billConfiguration.findFirst.mock.calls[0][0].where;
      expect(where.year).toEqual({
        equals: '2025/2026',
        mode: 'insensitive',
      });
      expect(where.itemName).toEqual({ equals: 'dues', mode: 'insensitive' });
      expect(paystackService.initialize).toHaveBeenCalledWith(
        expect.any(String),
        40,
        expect.any(Object),
        undefined,
      );
    });

    it('passes the amount through untouched when no priced bill matches', async () => {
      // Donations and other un-priced items are legitimately open-ended.
      prisma.billConfiguration.findFirst.mockResolvedValue(null);

      await service.initializePayment(initDto(250));

      expect(paystackService.initialize).toHaveBeenCalledWith(
        expect.any(String),
        250,
        expect.any(Object),
        undefined,
      );
    });
  });
});
