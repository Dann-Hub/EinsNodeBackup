import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DuesConfigService } from './dues-config.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AcademicYearsService } from '../academic-years/academic-years.service';
import { ActiveUserPayload } from '../common/types/active-user.type';

describe('DuesConfigService', () => {
  let service: DuesConfigService;
  let prisma: {
    billConfiguration: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
    };
    paymentAccount: {
      findUnique: jest.Mock;
    };
  };
  let academicYears: { getActive: jest.Mock };
  let auditLogs: { createLog: jest.Mock };

  const activeUser = {
    id: 'admin-1',
    email: 'admin@example.com',
  } as ActiveUserPayload;
  const ACTIVE_YEAR = '2025/2026';
  const ACCOUNT_SUMMARY = {
    select: {
      id: true,
      businessName: true,
      bankName: true,
      percentageCharge: true,
    },
  };
  const ACCOUNT_INCLUDE = {
    paymentAccount: ACCOUNT_SUMMARY,
    splitAccounts: {
      select: {
        id: true,
        sharePercent: true,
        paymentAccount: ACCOUNT_SUMMARY,
      },
      orderBy: { sharePercent: 'desc' },
    },
  };

  beforeEach(() => {
    prisma = {
      billConfiguration: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        delete: jest.fn(),
      },
      paymentAccount: {
        findUnique: jest.fn(),
      },
    };
    academicYears = {
      getActive: jest.fn().mockResolvedValue({ name: ACTIVE_YEAR }),
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    service = new DuesConfigService(
      prisma as unknown as PrismaService,
      academicYears as unknown as AcademicYearsService,
      auditLogs as unknown as AuditLogsService,
    );
  });

  describe('create', () => {
    it('creates the item under the active year with isActive true', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue(null);
      prisma.paymentAccount.findUnique.mockResolvedValue({
        id: 'acct-1',
        isActive: true,
      });
      prisma.billConfiguration.create.mockResolvedValue({
        id: 'cfg-1',
        itemName: 'Dues',
      });

      await service.create(
        { itemName: '  Dues  ', amount: 100, paymentAccountId: 'acct-1' },
        activeUser,
      );

      expect(prisma.billConfiguration.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          itemName: 'Dues',
          year: ACTIVE_YEAR,
          isActive: true,
          levels: [],
        }),
        include: ACCOUNT_INCLUDE,
      });
      // Sync pass flips stale years off and current year on.
      expect(prisma.billConfiguration.updateMany).toHaveBeenCalledTimes(2);
    });

    it('rejects a duplicate item for the same year', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue({ id: 'cfg-1' });

      await expect(
        service.create(
          { itemName: 'Dues', amount: 100, paymentAccountId: 'acct-1' },
          activeUser,
        ),
      ).rejects.toThrow(ConflictException);
      expect(prisma.billConfiguration.create).not.toHaveBeenCalled();
    });

    it('stores the chosen levels and collection account', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue(null);
      prisma.paymentAccount.findUnique.mockResolvedValue({
        id: 'acct-1',
        isActive: true,
      });
      prisma.billConfiguration.create.mockResolvedValue({ id: 'cfg-1' });

      await service.create(
        {
          itemName: 'Dues',
          amount: 100,
          levels: ['100', '200'],
          paymentAccountId: 'acct-1',
        },
        activeUser,
      );

      expect(prisma.paymentAccount.findUnique).toHaveBeenCalledWith({
        where: { id: 'acct-1' },
      });
      expect(prisma.billConfiguration.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          levels: ['100', '200'],
          paymentAccountId: 'acct-1',
        }),
        include: ACCOUNT_INCLUDE,
      });
    });

    it('rejects an unknown collection account', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue(null);
      prisma.paymentAccount.findUnique.mockResolvedValue(null);

      await expect(
        service.create(
          { itemName: 'Dues', amount: 100, paymentAccountId: 'ghost' },
          activeUser,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.billConfiguration.create).not.toHaveBeenCalled();
    });

    it('rejects a deactivated collection account', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue(null);
      prisma.paymentAccount.findUnique.mockResolvedValue({
        id: 'acct-1',
        isActive: false,
      });

      await expect(
        service.create(
          { itemName: 'Dues', amount: 100, paymentAccountId: 'acct-1' },
          activeUser,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.billConfiguration.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('blocks edits to configurations from a non-active year', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue({
        id: 'cfg-old',
        year: '2023/2024',
        itemName: 'Dues',
      });

      await expect(
        service.update('2023/2024', 'Dues', { amount: 120 }, activeUser),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.billConfiguration.update).not.toHaveBeenCalled();
    });

    it('updates a configuration belonging to the active year', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue({
        id: 'cfg-1',
        year: ACTIVE_YEAR,
        itemName: 'Dues',
      });
      prisma.billConfiguration.update.mockResolvedValue({
        id: 'cfg-1',
        year: ACTIVE_YEAR,
        itemName: 'Dues',
      });

      const result = await service.update(
        ACTIVE_YEAR,
        'Dues',
        { amount: 120, itemName: ' Dues ' },
        activeUser,
      );

      expect(prisma.billConfiguration.update).toHaveBeenCalledWith({
        where: { id: 'cfg-1' },
        data: { amount: 120, itemName: 'Dues' },
        include: ACCOUNT_INCLUDE,
      });
      expect(result.id).toBe('cfg-1');
    });

    it('keeps the existing collection account when given null or nothing', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue({
        id: 'cfg-1',
        year: ACTIVE_YEAR,
        itemName: 'Dues',
      });
      prisma.billConfiguration.update.mockResolvedValue({ id: 'cfg-1' });

      // PartialType's @IsOptional lets an explicit null through validation,
      // so the service has to neutralise it rather than detach the account.
      await service.update(
        ACTIVE_YEAR,
        'Dues',
        { paymentAccountId: null as unknown as string },
        activeUser,
      );

      expect(prisma.paymentAccount.findUnique).not.toHaveBeenCalled();
      const updateArgs = prisma.billConfiguration.update.mock.calls[0][0] as {
        data: Record<string, unknown>;
      };
      expect(updateArgs.data.paymentAccountId).toBeUndefined();
    });
  });

  describe('remove', () => {
    it('blocks deletes on locked (previous-year) configurations', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue({
        id: 'cfg-old',
        year: '2023/2024',
        itemName: 'Dues',
      });

      await expect(
        service.remove('2023/2024', 'Dues', activeUser),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.billConfiguration.delete).not.toHaveBeenCalled();
    });

    it('deletes a configuration from the active year', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue({
        id: 'cfg-1',
        year: ACTIVE_YEAR,
        itemName: 'Dues',
      });
      prisma.billConfiguration.delete.mockResolvedValue({});

      await service.remove(ACTIVE_YEAR, 'Dues', activeUser);

      expect(prisma.billConfiguration.delete).toHaveBeenCalledWith({
        where: { id: 'cfg-1' },
      });
    });
  });

  describe('findSpecificItem', () => {
    it('URL-decodes and trims the year and item name', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue({ id: 'cfg-1' });

      await service.findSpecificItem('2025%2F2026', 'Annual%20Dues');

      expect(prisma.billConfiguration.findFirst).toHaveBeenCalledWith({
        where: { year: '2025/2026', itemName: 'Annual Dues' },
        include: ACCOUNT_INCLUDE,
      });
    });

    it('throws NotFound when the item does not exist', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue(null);

      await expect(
        service.findSpecificItem('2025/2026', 'Ghost Item'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByYear', () => {
    it('throws NotFound when a year has no configurations', async () => {
      prisma.billConfiguration.findMany.mockResolvedValue([]);

      await expect(service.findByYear('1999/2000')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findAll', () => {
    it('syncs active flags then applies the given filters', async () => {
      prisma.billConfiguration.findMany.mockResolvedValue([]);

      await service.findAll({ search: 'dues', isActive: true });

      expect(prisma.billConfiguration.updateMany).toHaveBeenCalledTimes(2);
      expect(prisma.billConfiguration.findMany).toHaveBeenCalledWith({
        where: {
          itemName: { contains: 'dues', mode: 'insensitive' },
          isActive: true,
        },
        orderBy: { year: 'desc' },
        include: ACCOUNT_INCLUDE,
      });
    });
  });

  describe('getActive', () => {
    it('throws NotFound when no active configuration exists', async () => {
      prisma.billConfiguration.findFirst.mockResolvedValue(null);

      await expect(service.getActive()).rejects.toThrow(NotFoundException);
    });
  });
});
