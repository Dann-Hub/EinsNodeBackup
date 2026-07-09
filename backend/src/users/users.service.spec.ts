import { NotFoundException } from '@nestjs/common';
import { Request } from 'express';
import { UsersService, ActiveUser } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };
  let auditLogs: { createLog: jest.Mock };

  const activeUser: ActiveUser = { id: 'admin-1', email: 'admin@example.com' };
  const req = { headers: {}, socket: {} } as unknown as Request;

  beforeEach(() => {
    prisma = {
      user: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    service = new UsersService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
    );
  });

  describe('findAll', () => {
    it('paginates with skip/take and never selects the password hash', async () => {
      prisma.user.findMany.mockResolvedValue([]);

      await service.findAll(3, 10);

      const args = prisma.user.findMany.mock.calls[0][0];
      expect(args).toMatchObject({
        skip: 20,
        take: 10,
        orderBy: { createdAt: 'desc' },
      });
      expect(args.select).toBeDefined();
      expect(args.select.password).toBeUndefined();
      expect(args.select.email).toBe(true);
    });
  });

  describe('findOne', () => {
    it('throws NotFound for an unknown user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.findOne('ghost')).rejects.toThrow(NotFoundException);
    });

    it('returns the user when found', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });

      await expect(service.findOne('u1')).resolves.toEqual({ id: 'u1' });
    });
  });

  describe('update', () => {
    it('updates the user and records before/after snapshots in the audit log', async () => {
      const before = { id: 'u1', email: 'old@example.com' };
      const after = { id: 'u1', email: 'new@example.com' };
      prisma.user.findUnique.mockResolvedValue(before);
      prisma.user.update.mockResolvedValue(after);

      const result = await service.update(
        'u1',
        { email: 'new@example.com' },
        activeUser,
        req,
      );

      expect(result).toBe(after);
      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'UPDATE',
        'USER',
        activeUser,
        'u1',
        expect.stringContaining('new@example.com'),
        { before, after },
        req,
      );
    });

    it('refuses to update a missing user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.update('ghost', {}, activeUser, req),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('deletes an existing user', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'old@example.com',
      });
      prisma.user.delete.mockResolvedValue({});

      await service.remove('u1', activeUser, req);

      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u1' } });
    });

    it('refuses to delete a missing user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.remove('ghost', activeUser, req)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.user.delete).not.toHaveBeenCalled();
    });
  });
});
