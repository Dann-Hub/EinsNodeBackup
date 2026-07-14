import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AcademicYearsService } from './academic-years.service';
import { PrismaService } from '../prisma/prisma.service';
import { MembersService } from '../members/members.service';

describe('AcademicYearsService', () => {
  let service: AcademicYearsService;
  let prisma: {
    academicYear: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let tx: {
    academicYear: {
      findUnique: jest.Mock;
      updateMany: jest.Mock;
      update: jest.Mock;
    };
  };
  let membersService: { promoteAllMembers: jest.Mock };

  beforeEach(() => {
    tx = {
      academicYear: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn(),
      },
    };
    prisma = {
      academicYear: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
      $transaction: jest
        .fn()
        .mockImplementation((cb: (tx: unknown) => Promise<unknown>) => cb(tx)),
    };
    membersService = {
      promoteAllMembers: jest.fn().mockResolvedValue(undefined),
    };
    service = new AcademicYearsService(
      prisma as unknown as PrismaService,
      membersService as unknown as MembersService,
    );
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('create', () => {
    it('rejects a duplicate academic year name', async () => {
      prisma.academicYear.findUnique.mockResolvedValue({ id: 'y1' });

      await expect(service.create({ name: '2025/2026' })).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.academicYear.create).not.toHaveBeenCalled();
    });

    it('creates a new academic year', async () => {
      prisma.academicYear.findUnique.mockResolvedValue(null);
      prisma.academicYear.create.mockResolvedValue({
        id: 'y1',
        name: '2025/2026',
      });

      const result = await service.create({ name: '2025/2026' });

      expect(prisma.academicYear.create).toHaveBeenCalledWith({
        data: { name: '2025/2026' },
      });
      expect(result.id).toBe('y1');
    });
  });

  describe('activate', () => {
    it('throws NotFound for an unknown id', async () => {
      tx.academicYear.findUnique.mockResolvedValue(null);

      await expect(service.activate('ghost')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('returns early when the year is already active', async () => {
      const year = { id: 'y1', isActive: true };
      tx.academicYear.findUnique.mockResolvedValue(year);

      const result = await service.activate('y1');

      expect(result).toBe(year);
      expect(tx.academicYear.updateMany).not.toHaveBeenCalled();
      expect(tx.academicYear.update).not.toHaveBeenCalled();
    });

    it('deactivates the current year before activating the new one', async () => {
      tx.academicYear.findUnique.mockResolvedValue({
        id: 'y2',
        isActive: false,
      });
      tx.academicYear.update.mockResolvedValue({ id: 'y2', isActive: true });

      const result = await service.activate('y2');

      expect(tx.academicYear.updateMany).toHaveBeenCalledWith({
        where: { isActive: true },
        data: { isActive: false },
      });
      expect(tx.academicYear.update).toHaveBeenCalledWith({
        where: { id: 'y2' },
        data: { isActive: true },
      });
      expect(result.isActive).toBe(true);
    });

    it('does not promote members on a manual activation', async () => {
      tx.academicYear.findUnique.mockResolvedValue({
        id: 'y2',
        isActive: false,
      });
      tx.academicYear.update.mockResolvedValue({ id: 'y2', isActive: true });

      await service.activate('y2');

      expect(membersService.promoteAllMembers).not.toHaveBeenCalled();
    });
  });

  describe('handleAutomatedAcademicYearRollover', () => {
    it('creates the target year if missing, activates it and notifies clients', async () => {
      const currentYear = new Date().getFullYear();
      const targetName = `${currentYear}/${currentYear + 1}`;

      prisma.academicYear.findUnique.mockResolvedValue(null);
      prisma.academicYear.create.mockResolvedValue({
        id: 'y-new',
        name: targetName,
      });
      tx.academicYear.findUnique.mockResolvedValue({
        id: 'y-new',
        isActive: false,
      });
      tx.academicYear.update.mockResolvedValue({ id: 'y-new', isActive: true });

      await service.handleAutomatedAcademicYearRollover();

      expect(prisma.academicYear.create).toHaveBeenCalledWith({
        data: { name: targetName },
      });
      // The rollover is the only path that promotes, inside the transaction.
      expect(membersService.promoteAllMembers).toHaveBeenCalledWith(tx);
    });

    it('reuses an existing year record instead of creating a duplicate', async () => {
      prisma.academicYear.findUnique.mockResolvedValue({
        id: 'y-existing',
        isActive: false,
      });
      tx.academicYear.findUnique.mockResolvedValue({
        id: 'y-existing',
        isActive: true,
      });

      await service.handleAutomatedAcademicYearRollover();

      expect(prisma.academicYear.create).not.toHaveBeenCalled();
    });
  });

  describe('getActive', () => {
    it('returns the active year', async () => {
      prisma.academicYear.findFirst.mockResolvedValue({
        id: 'y1',
        isActive: true,
      });

      await expect(service.getActive()).resolves.toMatchObject({ id: 'y1' });
    });

    it('throws NotFound when no year is active', async () => {
      prisma.academicYear.findFirst.mockResolvedValue(null);

      await expect(service.getActive()).rejects.toThrow(NotFoundException);
    });
  });
});
