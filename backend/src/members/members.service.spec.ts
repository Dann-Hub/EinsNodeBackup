import { ConflictException, NotFoundException } from '@nestjs/common';
import { MemberCategory, Prisma } from '@prisma/client';
import { Request } from 'express';
import { MembersService } from './members.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ActiveUserPayload } from '../common/types/active-user.type';
import { CreateMemberDto } from './dto/create-member.dto';

describe('MembersService', () => {
  let service: MembersService;
  let prisma: {
    member: {
      create: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
    };
  };
  let auditLogs: { createLog: jest.Mock };

  const activeUser = {
    id: 'admin-1',
    email: 'admin@example.com',
    userName: 'Admin',
  } as ActiveUserPayload;
  const req = { headers: {}, socket: {} } as unknown as Request;

  beforeEach(() => {
    prisma = {
      member: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    service = new MembersService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
    );
  });

  describe('create', () => {
    const dto = (level?: string): CreateMemberDto => ({
      firstName: 'Ama',
      lastName: 'Owusu',
      level,
    });

    it('categorizes level 100 (and missing level) as FRESHER', async () => {
      prisma.member.create.mockResolvedValue({ id: 'm1', firstName: 'Ama' });

      await service.create(dto('100'), activeUser, req);
      expect(prisma.member.create.mock.calls[0][0].data.memberCategory).toBe(
        MemberCategory.FRESHER,
      );

      await service.create(dto(undefined), activeUser, req);
      expect(prisma.member.create.mock.calls[1][0].data.memberCategory).toBe(
        MemberCategory.FRESHER,
      );
    });

    it('categorizes levels 200-600 as CONTINUING', async () => {
      prisma.member.create.mockResolvedValue({ id: 'm1', firstName: 'Ama' });

      await service.create(dto('300'), activeUser, req);

      expect(prisma.member.create.mock.calls[0][0].data.memberCategory).toBe(
        MemberCategory.CONTINUING,
      );
    });

    it('writes an audit log entry for the new member', async () => {
      prisma.member.create.mockResolvedValue({
        id: 'm1',
        firstName: 'Ama',
        otherNames: null,
        lastName: 'Owusu',
      });

      await service.create(dto('100'), activeUser, req);

      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'CREATE',
        'MEMBER',
        activeUser,
        'm1',
        expect.stringContaining('Ama'),
        undefined,
        req,
        undefined,
        expect.objectContaining({ id: 'm1' }),
      );
    });

    it('maps duplicate-field Prisma errors to a ConflictException naming the field', async () => {
      prisma.member.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: ['indexNumber'] },
        }),
      );

      await expect(service.create(dto('100'), activeUser, req)).rejects.toThrow(
        /indexNumber/,
      );
      await expect(
        service.create(dto('100'), activeUser, req),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('findOne', () => {
    it('normalizes the identifier and reports account linkage', async () => {
      prisma.member.findFirst.mockResolvedValue({
        id: 'm1',
        firstName: 'Ama',
        user: { id: 'u1' },
      });

      const result = await service.findOne('  ue123456 ');

      const where = prisma.member.findFirst.mock.calls[0][0].where;
      expect(where.OR).toEqual([
        { indexNumber: 'UE123456' },
        { referenceNumber: 'UE123456' },
      ]);
      expect(result.hasUserAccount).toBe(true);
      expect(result).not.toHaveProperty('user');
    });

    it('sets hasUserAccount false when no user is linked', async () => {
      prisma.member.findFirst.mockResolvedValue({
        id: 'm1',
        user: null,
      });

      const result = await service.findOne('UE123456');
      expect(result.hasUserAccount).toBe(false);
    });

    it('throws NotFound for an unknown identifier', async () => {
      prisma.member.findFirst.mockResolvedValue(null);

      await expect(service.findOne('UE000000')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('recalculates the member category when level changes', async () => {
      prisma.member.findFirst.mockResolvedValue({
        id: 'm1',
        firstName: 'Ama',
        lastName: 'Owusu',
        user: null,
      });
      prisma.member.update.mockResolvedValue({ id: 'm1' });

      await service.update('UE123456', { level: '400' }, activeUser, req);

      const data = prisma.member.update.mock.calls[0][0].data;
      expect(data.memberCategory).toBe(MemberCategory.CONTINUING);
    });
  });

  describe('remove', () => {
    it('deletes the member and returns a confirmation', async () => {
      prisma.member.findFirst.mockResolvedValue({
        id: 'm1',
        firstName: 'Ama',
        lastName: 'Owusu',
        user: null,
      });
      prisma.member.delete.mockResolvedValue({});

      const result = await service.remove('UE123456', activeUser, req);

      expect(prisma.member.delete).toHaveBeenCalledWith({
        where: { id: 'm1' },
      });
      expect(result.message).toMatch(/deleted/i);
    });
  });

  describe('getPaymentHistory', () => {
    it('aggregates totals, dues, donations and status counts', async () => {
      prisma.member.findFirst.mockResolvedValue({ id: 'm1', user: null });
      prisma.member.findUnique.mockResolvedValue({
        id: 'm1',
        firstName: 'Ama',
        lastName: 'Owusu',
        indexNumber: 'UE123456',
        referenceNumber: null,
        department: 'CS',
        programme: 'BSc CS',
        level: '300',
        payments: [
          {
            amount: '50',
            paymentType: 'DUES',
            paymentStatus: 'FULL',
            paymentDate: new Date('2026-03-01'),
          },
          {
            amount: '20',
            paymentType: 'DUES',
            paymentStatus: 'PARTIAL',
            paymentDate: new Date('2026-02-01'),
          },
          {
            amount: '15.5',
            paymentType: 'DONATION',
            paymentStatus: 'FULL',
            paymentDate: new Date('2026-01-01'),
          },
        ],
      });

      const result = await service.getPaymentHistory('UE123456');

      expect(result.summary).toEqual({
        totalPayments: 3,
        totalPaid: 85.5,
        duesPaid: 70,
        donations: 15.5,
        fullPayments: 2,
        partialPayments: 1,
        lastPayment: new Date('2026-03-01'),
      });
    });
  });

  describe('findAll', () => {
    it('paginates and returns meta with total pages', async () => {
      prisma.member.findMany.mockResolvedValue([{ id: 'm1' }]);
      prisma.member.count.mockResolvedValue(45);

      const result = await service.findAll({ page: 2, limit: 20 });

      const findArgs = prisma.member.findMany.mock.calls[0][0];
      expect(findArgs.skip).toBe(20);
      expect(findArgs.take).toBe(20);
      expect(result.meta).toEqual({
        total: 45,
        page: 2,
        limit: 20,
        totalPages: 3,
      });
    });

    it('builds an OR search filter across identity fields', async () => {
      prisma.member.findMany.mockResolvedValue([]);
      prisma.member.count.mockResolvedValue(0);

      await service.findAll({ search: 'ama' });

      const where = prisma.member.findMany.mock.calls[0][0].where;
      expect(where.OR).toHaveLength(5);
      expect(where.OR[0]).toEqual({
        firstName: { contains: 'ama', mode: 'insensitive' },
      });
    });
  });
});
