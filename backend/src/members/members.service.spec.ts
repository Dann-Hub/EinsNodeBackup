import { ConflictException, NotFoundException } from '@nestjs/common';
import { MemberCategory, Prisma } from '@prisma/client';
import { Request } from 'express';
import { MembersService } from './members.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import { PermissionsService } from '../auth/permissions.service';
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
      updateMany: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
    };
  };
  let auditLogs: { createLog: jest.Mock };
  let storage: { uploadFile: jest.Mock };
  let permissions: { getEffectiveAccess: jest.Mock; invalidate: jest.Mock };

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
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        delete: jest.fn(),
        count: jest.fn(),
      },
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    storage = {
      uploadFile: jest
        .fn()
        .mockResolvedValue(
          'https://storage.googleapis.com/test-bucket/member-photos/abc.jpg',
        ),
    };
    permissions = {
      getEffectiveAccess: jest
        .fn()
        .mockResolvedValue({ permissions: [], positions: [] }),
      invalidate: jest.fn(),
    };
    service = new MembersService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
      storage as unknown as StorageService,
      permissions as unknown as PermissionsService,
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

    it('categorizes levels 200-400 as CONTINUING', async () => {
      prisma.member.create.mockResolvedValue({ id: 'm1', firstName: 'Ama' });

      await service.create(dto('300'), activeUser, req);
      expect(prisma.member.create.mock.calls[0][0].data.memberCategory).toBe(
        MemberCategory.CONTINUING,
      );

      await service.create(dto('400'), activeUser, req);
      expect(prisma.member.create.mock.calls[1][0].data.memberCategory).toBe(
        MemberCategory.CONTINUING,
      );
    });

    it('categorizes levels above 400 as ALUMNI', async () => {
      prisma.member.create.mockResolvedValue({ id: 'm1', firstName: 'Ama' });

      await service.create(dto('500'), activeUser, req);

      expect(prisma.member.create.mock.calls[0][0].data.memberCategory).toBe(
        MemberCategory.ALUMNI,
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

  describe('findOneForRequest', () => {
    const fullMember = (hasAccount: boolean) => ({
      id: 'm1',
      firstName: 'Ama',
      lastName: 'Owusu',
      otherNames: null,
      indexNumber: 'UE123456',
      referenceNumber: null,
      programme: 'BSc CS',
      level: '300',
      // Sensitive fields the public projection must strip:
      phone: '0244000000',
      email: 'ama@example.com',
      dateOfBirth: new Date('2004-01-01'),
      user: hasAccount ? { id: 'u1' } : null,
    });

    it('returns only the minimal projection to anonymous callers when the member has an account', async () => {
      prisma.member.findFirst.mockResolvedValue(fullMember(true));

      const result = await service.findOneForRequest('UE123456', undefined);

      expect(result).toEqual({
        id: 'm1',
        firstName: 'Ama',
        lastName: 'Owusu',
        otherNames: null,
        indexNumber: 'UE123456',
        referenceNumber: null,
        programme: 'BSc CS',
        level: '300',
        hasUserAccount: true,
      });
      expect(result).not.toHaveProperty('phone');
      expect(result).not.toHaveProperty('email');
      expect(result).not.toHaveProperty('dateOfBirth');
    });

    it('strips sensitive fields for non-privileged authenticated roles too', async () => {
      prisma.member.findFirst.mockResolvedValue(fullMember(true));

      const result = await service.findOneForRequest('UE123456', {
        id: 'u-member',
        role: 'MEMBER',
      });

      expect(result).not.toHaveProperty('phone');
      expect(result).not.toHaveProperty('dateOfBirth');
    });

    it.each(['ADMIN', 'PATRON'] as const)(
      'returns the full record to %s callers',
      async (role) => {
        prisma.member.findFirst.mockResolvedValue(fullMember(true));

        const result = await service.findOneForRequest('UE123456', {
          id: 'u-priv',
          role,
        });

        expect(result).toMatchObject({
          phone: '0244000000',
          email: 'ama@example.com',
          hasUserAccount: true,
        });
      },
    );

    it('returns the full record for a not-yet-claimed member so registration can prefill', async () => {
      prisma.member.findFirst.mockResolvedValue(fullMember(false));

      const result = await service.findOneForRequest('UE123456', undefined);

      expect(result).toMatchObject({
        phone: '0244000000',
        hasUserAccount: false,
      });
    });

    it('propagates NotFound for unknown identifiers', async () => {
      prisma.member.findFirst.mockResolvedValue(null);

      await expect(
        service.findOneForRequest('UE000000', undefined),
      ).rejects.toThrow(NotFoundException);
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

  describe('uploadPhoto', () => {
    it('uploads the file to GCS and stores the returned URL on the member', async () => {
      prisma.member.findFirst.mockResolvedValue({
        id: 'm1',
        firstName: 'Ama',
        otherNames: null,
        lastName: 'Owusu',
        user: null,
      });
      prisma.member.update.mockResolvedValue({ id: 'm1' });
      const file = {
        buffer: Buffer.from('img'),
        mimetype: 'image/jpeg',
        originalname: 'photo.jpg',
      } as Express.Multer.File;

      await service.uploadPhoto('UE123456', file, activeUser, req);

      expect(storage.uploadFile).toHaveBeenCalledWith(file, 'member-photos');
      expect(prisma.member.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: {
          photoUrl:
            'https://storage.googleapis.com/test-bucket/member-photos/abc.jpg',
        },
      });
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

    it('turns a foreign-key violation (existing payment history) into a clear Conflict', async () => {
      prisma.member.findFirst.mockResolvedValue({
        id: 'm1',
        firstName: 'Ama',
        lastName: 'Owusu',
        user: null,
      });
      prisma.member.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('FK violation', {
          code: 'P2003',
          clientVersion: 'test',
        }),
      );

      await expect(service.remove('UE123456', activeUser, req)).rejects.toThrow(
        ConflictException,
      );
      await expect(service.remove('UE123456', activeUser, req)).rejects.toThrow(
        /payment records/i,
      );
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
      expect(where.AND).toHaveLength(1);
      expect(where.AND[0].OR).toHaveLength(6);
      expect(where.AND[0].OR[0]).toEqual({
        firstName: { contains: 'ama', mode: 'insensitive' },
      });
    });

    // Each word has to match some identity field, but not necessarily the
    // same one — otherwise "ama mensah" only matches when a single column
    // contains the whole string, which no first/last name split ever does.
    it('requires every search word to match, across any identity field', async () => {
      prisma.member.findMany.mockResolvedValue([]);
      prisma.member.count.mockResolvedValue(0);

      await service.findAll({ search: '  ama   mensah ' });

      const where = prisma.member.findMany.mock.calls[0][0].where;
      expect(where.AND).toHaveLength(2);
      expect(where.AND[0].OR[0]).toEqual({
        firstName: { contains: 'ama', mode: 'insensitive' },
      });
      expect(where.AND[1].OR[0]).toEqual({
        firstName: { contains: 'mensah', mode: 'insensitive' },
      });
    });
  });

  describe('promoteAllMembers', () => {
    it('promotes each level once, descending, and graduates level 500', async () => {
      await service.promoteAllMembers();

      const calls = prisma.member.updateMany.mock.calls.map((c) => c[0]);
      // Descending order prevents a member being promoted twice in one run.
      expect(calls.map((c) => c.where.level)).toEqual([
        '500',
        '400',
        '300',
        '200',
        '100',
      ]);

      expect(calls[0].data).toEqual({
        memberCategory: 'ALUMNI',
        membershipStatus: 'GRADUATE',
      });
      expect(calls[1].data).toEqual({ level: '500' });
      expect(calls[4].data).toEqual({
        level: '200',
        memberCategory: 'CONTINUING',
      });

      // Alumni and deceased members are never touched.
      for (const call of calls) {
        expect(call.where.memberCategory).toEqual({ not: 'ALUMNI' });
        expect(call.where.membershipStatus).toEqual({ not: 'DECEASED' });
      }
    });

    it('runs against the provided transaction client when given one', async () => {
      const tx = {
        member: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      };

      await service.promoteAllMembers(
        tx as unknown as Prisma.TransactionClient,
      );

      expect(tx.member.updateMany).toHaveBeenCalledTimes(5);
      expect(prisma.member.updateMany).not.toHaveBeenCalled();
    });
  });
});
