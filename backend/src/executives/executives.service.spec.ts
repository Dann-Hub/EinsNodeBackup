import { ConflictException, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ExecutivesService } from './executives.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PermissionsService } from '../auth/permissions.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

describe('ExecutivesService', () => {
  let service: ExecutivesService;
  let prisma: {
    member: { findFirst: jest.Mock };
    executive: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
    };
  };
  let auditLogs: { createLog: jest.Mock };
  let permissions: { invalidate: jest.Mock };

  const patron: AuthUser = {
    id: 'u-patron',
    email: 'patron@eins.org',
    role: UserRole.PATRON,
  };

  const member = {
    id: 'm1',
    indexNumber: 'UE123456',
    referenceNumber: null,
    firstName: 'Ama',
    lastName: 'Owusu',
  };

  beforeEach(() => {
    prisma = {
      member: { findFirst: jest.fn() },
      executive: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
      },
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    permissions = { invalidate: jest.fn() };
    service = new ExecutivesService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
      permissions as unknown as PermissionsService,
    );
  });

  describe('create', () => {
    const dto = {
      memberIdentifier: 'UE123456',
      positionId: 'pos-president',
      startDate: '2026-09-01',
    };

    it('rejects only a duplicate CURRENT term in the same position', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.executive.findFirst.mockResolvedValue({ id: 'ex-existing' });

      await expect(service.create(dto, patron)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.executive.findFirst).toHaveBeenCalledWith({
        where: {
          memberId: 'm1',
          positionId: 'pos-president',
          isCurrent: true,
        },
      });
    });

    it('allows re-appointment after past terms (term history is legal)', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      // No CURRENT term in this position — past terms don't block
      prisma.executive.findFirst.mockResolvedValue(null);
      const created = {
        id: 'ex-1',
        member,
        position: { title: 'President' },
      };
      prisma.executive.create.mockResolvedValue(created);

      const result = await service.create(dto, patron);

      expect(result).toBe(created);
      expect(permissions.invalidate).toHaveBeenCalled();
      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'CREATE',
        'EXECUTIVE',
        patron,
        'ex-1',
        expect.stringContaining('President'),
        expect.anything(),
        undefined,
      );
    });

    it('404s for an unknown member identifier', async () => {
      prisma.member.findFirst.mockResolvedValue(null);

      await expect(service.create(dto, patron)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('endAllCurrentTerms', () => {
    it('flags every current term as ended with an end date, and invalidates cached permissions', async () => {
      const currentTerms = [
        { id: 'ex-1', member, position: { title: 'President' } },
        { id: 'ex-2', member, position: { title: 'Treasurer' } },
      ];
      prisma.executive.findMany.mockResolvedValue(currentTerms);
      prisma.executive.updateMany.mockResolvedValue({ count: 2 });

      const result = await service.endAllCurrentTerms(patron);

      expect(result).toEqual({ ended: 2 });
      expect(prisma.executive.updateMany).toHaveBeenCalledWith({
        where: { isCurrent: true },
        data: { isCurrent: false, endDate: expect.any(Date) },
      });
      expect(permissions.invalidate).toHaveBeenCalled();
      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'END_ALL_TERMS',
        'EXECUTIVE',
        patron,
        undefined,
        expect.stringContaining('2'),
        { before: currentTerms },
        undefined,
      );
    });

    it('is a no-op write when there are no current terms', async () => {
      prisma.executive.findMany.mockResolvedValue([]);

      const result = await service.endAllCurrentTerms(patron);

      expect(result).toEqual({ ended: 0 });
      expect(prisma.executive.updateMany).not.toHaveBeenCalled();
    });
  });

  it('lookups prefer the current term over past ones', async () => {
    prisma.executive.findFirst.mockResolvedValue({
      id: 'ex-current',
      member,
      position: { title: 'President' },
    });

    await service.findOne('UE123456');

    expect(prisma.executive.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
      }),
    );
  });
});
