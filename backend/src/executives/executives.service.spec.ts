import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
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
    position: { findUnique: jest.Mock };
    academicYear: { findFirst: jest.Mock };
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

  // A sitting president: MEMBER role whose position grants executives.appoint
  const president: AuthUser = {
    id: 'u-president',
    email: 'president@eins.org',
    role: UserRole.MEMBER,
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
      position: { findUnique: jest.fn() },
      // No active academic year by default — create() must tolerate that
      academicYear: { findFirst: jest.fn().mockResolvedValue(null) },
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
      prisma.position.findUnique.mockResolvedValue({
        title: 'President',
        permissions: ['executives.appoint'],
      });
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
      prisma.position.findUnique.mockResolvedValue({
        title: 'President',
        permissions: ['executives.appoint'],
      });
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

    it('resolves the member identifier case-insensitively, trimmed', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.position.findUnique.mockResolvedValue({
        title: 'President',
        permissions: [],
      });
      prisma.executive.findFirst.mockResolvedValue(null);
      prisma.executive.create.mockResolvedValue({
        id: 'ex-1',
        member,
        position: { title: 'President' },
      });

      await service.create({ ...dto, memberIdentifier: ' ue123456 ' }, patron);

      expect(prisma.member.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [
            { indexNumber: { equals: 'ue123456', mode: 'insensitive' } },
            { referenceNumber: { equals: 'ue123456', mode: 'insensitive' } },
          ],
        },
      });
    });

    it('404s for an unknown position', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.position.findUnique.mockResolvedValue(null);

      await expect(service.create(dto, patron)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  // A position holding executives.appoint (the president) can manage
  // appointments, but never for positions that themselves carry appointment
  // power — that stays staff-only.
  describe('appointment-power escalation guard', () => {
    const organizer = { title: 'Organizer', permissions: ['events.manage'] };
    const presidency = {
      title: 'President',
      permissions: ['executives.appoint', 'reports.view'],
    };

    it('lets a MEMBER-role appointer appoint into a normal position', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.position.findUnique.mockResolvedValue(organizer);
      prisma.executive.findFirst.mockResolvedValue(null);
      prisma.executive.create.mockResolvedValue({
        id: 'ex-1',
        member,
        position: organizer,
      });

      await expect(
        service.create(
          {
            memberIdentifier: 'UE123456',
            positionId: 'pos-org',
            startDate: '2026-09-01',
          },
          president,
        ),
      ).resolves.toBeDefined();
    });

    it('blocks a MEMBER-role appointer from appointing into an appointer position', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.position.findUnique.mockResolvedValue(presidency);

      await expect(
        service.create(
          {
            memberIdentifier: 'UE123456',
            positionId: 'pos-president',
            startDate: '2026-09-01',
          },
          president,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.executive.create).not.toHaveBeenCalled();
    });

    it('blocks a MEMBER-role appointer from editing or moving a term into an appointer position', async () => {
      // Existing term is in an appointer position — untouchable
      prisma.executive.findFirst.mockResolvedValue({
        id: 'ex-1',
        positionId: 'pos-president',
        member,
        position: presidency,
      });

      await expect(
        service.update('UE123456', { isCurrent: false }, president),
      ).rejects.toBeInstanceOf(ForbiddenException);

      // Existing term is normal, but the move targets an appointer position
      prisma.executive.findFirst.mockResolvedValue({
        id: 'ex-2',
        positionId: 'pos-org',
        member,
        position: organizer,
      });
      prisma.position.findUnique.mockResolvedValue(presidency);

      await expect(
        service.update('UE123456', { positionId: 'pos-president' }, president),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.executive.update).not.toHaveBeenCalled();
    });

    it('blocks a MEMBER-role appointer from deleting an appointer term, but staff may', async () => {
      prisma.executive.findFirst.mockResolvedValue({
        id: 'ex-1',
        positionId: 'pos-president',
        member,
        position: presidency,
      });

      await expect(
        service.remove('UE123456', president),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.executive.delete).not.toHaveBeenCalled();

      prisma.executive.delete.mockResolvedValue({});
      await expect(service.remove('UE123456', patron)).resolves.toBeDefined();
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
