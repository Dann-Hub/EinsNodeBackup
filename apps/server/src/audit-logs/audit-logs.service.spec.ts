import { Request } from 'express';
import { AuditLogsService } from './audit-logs.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AuditLogsService', () => {
  let service: AuditLogsService;
  let prisma: {
    auditLog: {
      create: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: 'log-1' }),
        findMany: jest.fn(),
        count: jest.fn(),
      },
    };
    service = new AuditLogsService(prisma as unknown as PrismaService);
  });

  describe('createLog', () => {
    it('records the acting user id, email and name', async () => {
      await service.createLog(
        'CREATE',
        'MEMBER',
        { id: 'u1', email: 'admin@example.com', userName: 'Admin' },
        'm1',
        'Created member',
      );

      const data = prisma.auditLog.create.mock.calls[0][0].data;
      expect(data).toMatchObject({
        action: 'CREATE',
        entity: 'MEMBER',
        entityId: 'm1',
        userId: 'u1',
        userEmail: 'admin@example.com',
        userName: 'Admin',
      });
    });

    it('never stores a member id in userId — falls back to null for anonymous actors', async () => {
      await service.createLog(
        'CREATE',
        'PAYMENT',
        null,
        'p1',
        'Public payment',
        undefined,
        undefined,
        undefined,
        {
          id: 'member-1',
          email: 'member@example.com',
          firstName: 'Ama',
          otherNames: null,
          lastName: 'Owusu',
        },
      );

      const data = prisma.auditLog.create.mock.calls[0][0].data;
      expect(data.userId).toBeNull();
      // Member details may still label the text fields.
      expect(data.userEmail).toBe('member@example.com');
      expect(data.userName).toBe('Ama Owusu');
    });

    it('defaults to SYSTEM/PUBLIC and Anonymous Web User with no actor at all', async () => {
      await service.createLog('LOGIN', 'USER');

      const data = prisma.auditLog.create.mock.calls[0][0].data;
      expect(data.userEmail).toBe('SYSTEM/PUBLIC');
      expect(data.userName).toBe('Anonymous Web User');
      expect(data.ipAddress).toBe('0.0.0.0');
    });

    it('extracts the client IP from x-forwarded-for', async () => {
      const req = {
        headers: {
          'x-forwarded-for': '203.0.113.7, 10.0.0.1',
          'user-agent': 'jest-test',
        },
        socket: { remoteAddress: '127.0.0.1' },
      } as unknown as Request;

      await service.createLog(
        'LOGIN',
        'USER',
        { id: 'u1', email: 'a@b.c' },
        undefined,
        undefined,
        undefined,
        req,
      );

      const data = prisma.auditLog.create.mock.calls[0][0].data;
      expect(data.ipAddress).toBe('203.0.113.7');
      expect(data.userAgent).toBe('jest-test');
    });

    it('writes through the provided transaction client when given', async () => {
      const txCreate = jest.fn().mockResolvedValue({ id: 'log-tx' });
      const tx = { auditLog: { create: txCreate } };

      await service.createLog(
        'UPDATE',
        'USER',
        { id: 'u1', email: 'a@b.c' },
        undefined,
        undefined,
        undefined,
        undefined,
        tx as never,
      );

      expect(txCreate).toHaveBeenCalled();
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('filters by action/entity and searches text fields', async () => {
      prisma.auditLog.findMany.mockResolvedValue([]);
      prisma.auditLog.count.mockResolvedValue(0);

      await service.findAll({
        action: 'CREATE',
        entity: 'MEMBER',
        search: 'ama',
        page: 1,
        limit: 20,
      });

      const where = prisma.auditLog.findMany.mock.calls[0][0].where;
      expect(where.action).toBe('CREATE');
      expect(where.entity).toBe('MEMBER');
      expect(where.OR).toHaveLength(3);
    });

    it('returns pagination metadata', async () => {
      prisma.auditLog.findMany.mockResolvedValue([{ id: 'log-1' }]);
      prisma.auditLog.count.mockResolvedValue(41);

      const result = await service.findAll({ page: 2, limit: 20 });

      expect(result.meta).toEqual({
        total: 41,
        page: 2,
        limit: 20,
        totalPages: 3,
      });
      expect(prisma.auditLog.findMany.mock.calls[0][0].skip).toBe(20);
    });
  });
});
