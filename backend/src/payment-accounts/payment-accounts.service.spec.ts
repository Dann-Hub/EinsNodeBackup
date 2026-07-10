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
  };
  let auditLogs: { createLog: jest.Mock };
  let paystackService: {
    listBanks: jest.Mock;
    resolveAccount: jest.Mock;
    createSubaccount: jest.Mock;
    updateSubaccount: jest.Mock;
    getSubaccount: jest.Mock;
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
      expect(result.isVerified).toBe(true);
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
});
