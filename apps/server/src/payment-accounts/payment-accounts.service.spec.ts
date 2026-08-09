import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PaymentAccountsService } from './payment-accounts.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PaystackService } from '../payments/paystack.service';
import { ActiveUserPayload } from '../common/types/active-user.type';
import { CreatePaymentAccountDto } from './dto/create-payment-account.dto';

describe('PaymentAccountsService', () => {
  let service: PaymentAccountsService;
  let prisma: {
    paymentAccount: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    payment: {
      aggregate: jest.Mock;
      count: jest.Mock;
      findMany: jest.Mock;
    };
    billConfiguration: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditLogs: { createLog: jest.Mock };
  let paystackService: {
    listBanks: jest.Mock;
    resolveAccount: jest.Mock;
    createSubaccount: jest.Mock;
    updateSubaccount: jest.Mock;
    getSubaccount: jest.Mock;
    listSettlements: jest.Mock;
  };

  const activeUser = {
    id: 'admin-1',
    email: 'admin@example.com',
  } as ActiveUserPayload;

  const createDto: CreatePaymentAccountDto = {
    businessName: 'Association Dues',
    settlementBank: 'MTN',
    bankName: 'MTN Mobile Money',
    accountNumber: '0551234567',
  };

  beforeEach(() => {
    prisma = {
      paymentAccount: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn().mockImplementation(({ data }) => ({
          id: 'acct-1',
          isActive: true,
          ...data,
        })),
        update: jest.fn().mockImplementation(({ data }) => ({
          id: 'acct-1',
          ...data,
        })),
      },
      payment: {
        aggregate: jest.fn().mockResolvedValue({
          _sum: { amount: null },
          _count: 0,
        }),
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      billConfiguration: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest
        .fn()
        .mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    paystackService = {
      listBanks: jest.fn(),
      resolveAccount: jest.fn().mockResolvedValue({
        account_number: '0551234567',
        account_name: 'John Doe',
      }),
      createSubaccount: jest.fn().mockResolvedValue({
        id: 1985989,
        subaccount_code: 'ACCT_test123',
        is_verified: false,
        bank: 28,
        domain: 'test',
        product: 'collection',
        integration: 1358289,
        settlement_schedule: 'AUTO',
        managed_by_integration: 1358289,
        migrate: false,
      }),
      updateSubaccount: jest.fn().mockResolvedValue({ is_verified: true }),
      getSubaccount: jest.fn(),
      listSettlements: jest.fn().mockResolvedValue({
        status: true,
        message: 'Settlements retrieved',
        data: [],
        meta: { total: 0, skipped: 0, perPage: 100, page: 1, pageCount: 1 },
      }),
    };

    service = new PaymentAccountsService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
      paystackService as unknown as PaystackService,
    );
  });

  describe('listBanks', () => {
    it('defaults to Ghana mobile-money channels', async () => {
      await service.listBanks();

      expect(paystackService.listBanks).toHaveBeenCalledWith({
        country: 'ghana',
        type: 'mobile_money',
        currency: 'GHS',
      });
    });

    it('maps the bank channel to GhIPSS', async () => {
      await service.listBanks('bank');

      expect(paystackService.listBanks).toHaveBeenCalledWith({
        country: 'ghana',
        type: 'ghipss',
        currency: 'GHS',
      });
    });
  });

  describe('create', () => {
    it('resolves the account, creates the Paystack subaccount, and persists a row', async () => {
      const result = await service.create(createDto, activeUser);

      expect(paystackService.resolveAccount).toHaveBeenCalledWith(
        '0551234567',
        'MTN',
      );
      expect(paystackService.createSubaccount).toHaveBeenCalledWith(
        expect.objectContaining({ currency: 'GHS', percentage_charge: 5 }),
      );
      expect(prisma.paymentAccount.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            subaccountCode: 'ACCT_test123',
            accountName: 'John Doe',
            createdById: 'admin-1',
            paystackId: 1985989,
            bankId: 28,
            domain: 'test',
            product: 'collection',
            integrationId: 1358289,
            settlementSchedule: 'AUTO',
            managedByIntegration: 1358289,
            migrated: false,
          }),
        }),
      );
      expect(result.subaccountCode).toBe('ACCT_test123');
      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'CREATE',
        'PaymentAccount',
        activeUser,
        'ACCT_test123',
        expect.any(String),
        expect.any(Object),
        undefined,
      );
    });

    it('translates a duplicate bank account into a ConflictException', async () => {
      prisma.paymentAccount.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('duplicate', {
          code: 'P2002',
          clientVersion: '7.8.0',
        }),
      );

      await expect(service.create(createDto, activeUser)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('update', () => {
    it('throws NotFoundException when the account does not exist', async () => {
      prisma.paymentAccount.findUnique.mockResolvedValue(null);

      await expect(
        service.update('missing-id', { isActive: false }, activeUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('pushes only the changed fields to Paystack and updates the local row', async () => {
      prisma.paymentAccount.findUnique.mockResolvedValue({
        id: 'acct-1',
        subaccountCode: 'ACCT_test123',
        businessName: 'Association Dues',
        percentageCharge: 2,
        isActive: true,
        isVerified: false,
      });

      const result = await service.update(
        'acct-1',
        { isActive: false },
        activeUser,
      );

      expect(paystackService.updateSubaccount).toHaveBeenCalledWith(
        'ACCT_test123',
        { active: false },
      );
      expect(paystackService.resolveAccount).not.toHaveBeenCalled();
      expect(result.isVerified).toBe(true);
    });

    it('re-resolves and pushes settlement details when the bank account changes', async () => {
      prisma.paymentAccount.findUnique
        .mockResolvedValueOnce({
          id: 'acct-1',
          subaccountCode: 'ACCT_test123',
          settlementBank: 'MTN',
          bankName: 'MTN Mobile Money',
          accountNumber: '0551234567',
          accountName: 'John Doe',
          currency: 'GHS',
        })
        // duplicate pre-check
        .mockResolvedValueOnce(null);
      paystackService.resolveAccount.mockResolvedValue({
        account_number: '0209999999',
        account_name: 'Jane Doe',
      });

      const result = await service.update(
        'acct-1',
        {
          settlementBank: 'VOD',
          bankName: 'Telecel Cash',
          accountNumber: '0209999999',
        },
        activeUser,
      );

      expect(paystackService.resolveAccount).toHaveBeenCalledWith(
        '0209999999',
        'VOD',
      );
      expect(paystackService.updateSubaccount).toHaveBeenCalledWith(
        'ACCT_test123',
        { settlement_bank: 'VOD', account_number: '0209999999' },
      );
      expect(prisma.paymentAccount.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            settlementBank: 'VOD',
            bankName: 'Telecel Cash',
            accountNumber: '0209999999',
            accountName: 'Jane Doe',
          }),
        }),
      );
      expect(result.accountName).toBe('Jane Doe');
    });

    it('keeps the other half of the settlement pair when only one side changes', async () => {
      prisma.paymentAccount.findUnique
        .mockResolvedValueOnce({
          id: 'acct-1',
          subaccountCode: 'ACCT_test123',
          settlementBank: 'MTN',
          bankName: 'MTN Mobile Money',
          accountNumber: '0551234567',
          accountName: 'John Doe',
          currency: 'GHS',
        })
        .mockResolvedValueOnce(null);

      await service.update(
        'acct-1',
        { accountNumber: '0557654321' },
        activeUser,
      );

      expect(paystackService.updateSubaccount).toHaveBeenCalledWith(
        'ACCT_test123',
        { settlement_bank: 'MTN', account_number: '0557654321' },
      );
    });

    it('rejects a settlement change that collides with another account before touching Paystack', async () => {
      prisma.paymentAccount.findUnique
        .mockResolvedValueOnce({
          id: 'acct-1',
          subaccountCode: 'ACCT_test123',
          settlementBank: 'MTN',
          accountNumber: '0551234567',
          currency: 'GHS',
        })
        .mockResolvedValueOnce({ id: 'acct-2' });

      await expect(
        service.update('acct-1', { accountNumber: '0209999999' }, activeUser),
      ).rejects.toThrow(ConflictException);
      expect(paystackService.updateSubaccount).not.toHaveBeenCalled();
      expect(prisma.paymentAccount.update).not.toHaveBeenCalled();
    });

    it('translates a duplicate-row race on save into a ConflictException', async () => {
      prisma.paymentAccount.findUnique
        .mockResolvedValueOnce({
          id: 'acct-1',
          subaccountCode: 'ACCT_test123',
          settlementBank: 'MTN',
          accountNumber: '0551234567',
          currency: 'GHS',
        })
        .mockResolvedValueOnce(null);
      prisma.paymentAccount.update.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('duplicate', {
          code: 'P2002',
          clientVersion: '7.8.0',
        }),
      );

      await expect(
        service.update('acct-1', { accountNumber: '0209999999' }, activeUser),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    it('reconciles isVerified against Paystack for each account', async () => {
      prisma.paymentAccount.findMany.mockResolvedValue([
        { id: 'acct-1', subaccountCode: 'ACCT_test123', isVerified: false },
      ]);
      paystackService.getSubaccount.mockResolvedValue({ is_verified: true });

      const result = await service.findAll();

      expect(prisma.paymentAccount.update).toHaveBeenCalledWith({
        where: { id: 'acct-1' },
        data: { isVerified: true },
      });
      expect(result[0].isVerified).toBe(true);
    });

    it('reconciles percentageCharge when Paystack disagrees', async () => {
      prisma.paymentAccount.findMany.mockResolvedValue([
        {
          id: 'acct-1',
          subaccountCode: 'ACCT_test123',
          isVerified: true,
          percentageCharge: 5,
        },
      ]);
      paystackService.getSubaccount.mockResolvedValue({
        is_verified: true,
        percentage_charge: 30,
      });

      await service.findAll();

      expect(prisma.paymentAccount.update).toHaveBeenCalledWith({
        where: { id: 'acct-1' },
        data: { isVerified: true, percentageCharge: 30 },
      });
    });

    it('keeps the local row when the Paystack sync call fails', async () => {
      const account = {
        id: 'acct-1',
        subaccountCode: 'ACCT_test123',
        isVerified: false,
      };
      prisma.paymentAccount.findMany.mockResolvedValue([account]);
      paystackService.getSubaccount.mockRejectedValue(new Error('down'));

      const result = await service.findAll();

      expect(prisma.paymentAccount.update).not.toHaveBeenCalled();
      expect(result[0]).toBe(account);
    });
  });

  describe('getStats', () => {
    const account = {
      id: 'acct-1',
      subaccountCode: 'ACCT_test123',
      percentageCharge: 30,
    };

    const settlement = (
      status: string,
      effective: number,
      date: string | null = null,
    ) => ({
      id: Math.floor(Math.random() * 100000),
      status,
      effective_amount: effective,
      total_amount: effective + 100,
      total_fees: 100,
      settlement_date: date,
    });

    beforeEach(() => {
      prisma.paymentAccount.findUnique.mockResolvedValue(account);
    });

    it('throws NotFoundException when the account does not exist', async () => {
      prisma.paymentAccount.findUnique.mockResolvedValue(null);

      await expect(service.getStats('missing')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('derives pending settlement as net received minus what Paystack has settled', async () => {
      prisma.payment.findMany.mockResolvedValue([
        // Exact split stored at record time.
        {
          amount: '120',
          metadata: {
            split: {
              gatewayFee: 2.34,
              platformShare: 33.66,
              subaccountShare: 84,
              estimated: false,
            },
          },
        },
        // Legacy row: no stored split, estimated from percentageCharge (30%).
        { amount: '100', metadata: null },
      ]);
      paystackService.listSettlements.mockResolvedValue({
        status: true,
        message: 'ok',
        // Amounts in pesewas.
        data: [
          settlement('success', 10000, '2026-07-01T00:00:00.000Z'),
          settlement('success', 5000, '2026-07-08T00:00:00.000Z'),
          settlement('pending', 2000),
          settlement('failed', 9999),
        ],
        meta: { total: 4, skipped: 0, perPage: 100, page: 1, pageCount: 1 },
      });

      const stats = await service.getStats('acct-1');

      expect(stats.totalReceived).toBe(220);
      expect(stats.netReceived).toBe(154); // 84 exact + 70 estimated
      expect(stats.gatewayFees).toBe(2.34); // legacy row's fee is unknown
      expect(stats.platformShare).toBe(63.66); // 33.66 exact + 30 estimated
      expect(stats.hasEstimates).toBe(true);
      expect(stats.transactionCount).toBe(2);
      expect(stats.settlements).toEqual({
        totalSettled: 150,
        settledCount: 2,
        // netReceived (154) minus totalSettled (150); Paystack's own
        // pending batch (20) is irrelevant to the figure.
        pendingSettlement: 4,
        lastSettlementDate: '2026-07-08T00:00:00.000Z',
      });
      expect(paystackService.listSettlements).toHaveBeenCalledWith({
        subaccount: 'ACCT_test123',
        page: 1,
        perPage: 100,
      });
    });

    it('clamps pending settlement at zero when settled exceeds net received', async () => {
      prisma.payment.findMany.mockResolvedValue([
        { amount: '100', metadata: null }, // 30% estimate → net 70
      ]);
      paystackService.listSettlements.mockResolvedValue({
        status: true,
        message: 'ok',
        data: [settlement('success', 7500)], // GHS 75 settled
        meta: { total: 1, skipped: 0, perPage: 100, page: 1, pageCount: 1 },
      });

      const stats = await service.getStats('acct-1');

      expect(stats.settlements?.pendingSettlement).toBe(0);
    });

    it('reports hasEstimates false when every row carries a stored split', async () => {
      prisma.payment.findMany.mockResolvedValue([
        {
          amount: '120',
          metadata: {
            split: {
              gatewayFee: 2.34,
              platformShare: 33.66,
              subaccountShare: 84,
              estimated: false,
            },
          },
        },
      ]);

      const stats = await service.getStats('acct-1');

      expect(stats.netReceived).toBe(84);
      expect(stats.hasEstimates).toBe(false);
    });

    it('walks Paystack pagination until the last page', async () => {
      const fullPage = Array.from({ length: 100 }, () =>
        settlement('success', 1000),
      );
      paystackService.listSettlements
        .mockResolvedValueOnce({
          status: true,
          message: 'ok',
          data: fullPage,
          meta: { total: 101, skipped: 0, perPage: 100, page: 1, pageCount: 2 },
        })
        .mockResolvedValueOnce({
          status: true,
          message: 'ok',
          data: [settlement('success', 1000)],
          meta: { total: 101, skipped: 0, perPage: 100, page: 2, pageCount: 2 },
        });

      const stats = await service.getStats('acct-1');

      expect(paystackService.listSettlements).toHaveBeenCalledTimes(2);
      expect(stats.settlements?.settledCount).toBe(101);
    });

    it('returns null settlements instead of zeros when Paystack is unreachable', async () => {
      paystackService.listSettlements.mockRejectedValue(new Error('down'));

      const stats = await service.getStats('acct-1');

      expect(stats.settlements).toBeNull();
      expect(stats.totalReceived).toBe(0);
    });

    it('counts legacy unlinked payments via bills pointing at the account', async () => {
      prisma.billConfiguration.findMany.mockResolvedValue([
        { year: '2025/2026', itemName: 'DUES' },
      ]);

      await service.getStats('acct-1');

      expect(prisma.payment.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { paymentAccountId: 'acct-1' },
            {
              paymentAccountId: null,
              paymentMethod: 'ONLINE',
              academicYear: '2025/2026',
              paymentType: { equals: 'DUES', mode: 'insensitive' },
            },
          ],
        },
        select: { amount: true, metadata: true },
      });
    });
  });

  describe('listSettlements', () => {
    it('maps Paystack subunit amounts to GHS', async () => {
      prisma.paymentAccount.findUnique.mockResolvedValue({
        id: 'acct-1',
        subaccountCode: 'ACCT_test123',
      });
      paystackService.listSettlements.mockResolvedValue({
        status: true,
        message: 'ok',
        data: [
          {
            id: 11,
            status: 'success',
            currency: 'GHS',
            total_amount: 10000,
            total_fees: 250,
            effective_amount: 9750,
            settlement_date: '2026-07-01T00:00:00.000Z',
            settled_by: null,
            domain: 'live',
          },
        ],
        meta: { total: 1, skipped: 0, perPage: 20, page: 1, pageCount: 1 },
      });

      const result = await service.listSettlements('acct-1', 1, 20);

      expect(paystackService.listSettlements).toHaveBeenCalledWith({
        subaccount: 'ACCT_test123',
        page: 1,
        perPage: 20,
      });
      expect(result.data[0]).toMatchObject({
        id: 11,
        status: 'success',
        totalAmount: 100,
        totalFees: 2.5,
        effectiveAmount: 97.5,
      });
      expect(result.meta.total).toBe(1);
    });
  });

  describe('listTransactions', () => {
    it('pages the account’s payments newest-first with member info and a split per row', async () => {
      prisma.paymentAccount.findUnique.mockResolvedValue({
        id: 'acct-1',
        subaccountCode: 'ACCT_test123',
        percentageCharge: 5,
      });
      prisma.payment.count.mockResolvedValue(41);
      prisma.payment.findMany.mockResolvedValue([
        // Stored split wins; legacy row falls back to a 5% estimate.
        {
          id: 'pay-1',
          amount: '120',
          metadata: {
            split: {
              gatewayFee: 2.34,
              platformShare: 33.66,
              subaccountShare: 84,
              estimated: false,
            },
          },
        },
        { id: 'pay-2', amount: '50', metadata: null },
      ]);

      const result = await service.listTransactions('acct-1', 2, 20);

      expect(result.data[0].split).toEqual({
        gatewayFee: 2.34,
        platformShare: 33.66,
        subaccountShare: 84,
        estimated: false,
      });
      expect(result.data[1].split).toEqual({
        gatewayFee: null,
        platformShare: 2.5,
        subaccountShare: 47.5,
        estimated: true,
      });

      expect(prisma.payment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { paymentDate: 'desc' },
          skip: 20,
          take: 20,
          include: {
            member: {
              select: {
                firstName: true,
                lastName: true,
                indexNumber: true,
                referenceNumber: true,
              },
            },
          },
        }),
      );
      expect(result.meta).toEqual({
        total: 41,
        page: 2,
        perPage: 20,
        pageCount: 3,
      });
    });
  });
});
