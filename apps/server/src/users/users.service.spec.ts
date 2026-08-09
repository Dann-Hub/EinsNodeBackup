import { NotFoundException } from '@nestjs/common';
import { Request } from 'express';
import { UsersService, ActiveUser } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MailService } from '../mail/mail.service';

// Mirrors MailService.sendBranded: renders the template against a stub
// catalog and hands the result to send(), so assertions on send() still see
// [to, subject, html] and templates get exercised rather than stubbed out.
const BRAND_STUB = {
  'brand.name': 'Test Association',
  'brand.siteUrl': 'https://test.example',
};

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
      groupBy: jest.Mock;
    };
  };
  let auditLogs: { createLog: jest.Mock };
  let mail: { send: jest.Mock; sendBranded: jest.Mock };

  const activeUser: ActiveUser = { id: 'admin-1', email: 'admin@example.com' };
  const req = { headers: {}, socket: {} } as unknown as Request;

  beforeEach(() => {
    prisma = {
      user: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
      },
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    mail = {
      send: jest.fn().mockResolvedValue(true),
      sendBranded: jest.fn(
        (
          to: string,
          build: (b: Record<string, string>) => {
            subject: string;
            html: string;
          },
        ) => {
          const { subject, html } = build(BRAND_STUB);
          return mail.send(to, subject, html);
        },
      ),
    };
    service = new UsersService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
      mail as unknown as MailService,
    );
  });

  describe('findAll', () => {
    it('paginates with skip/take and never selects the password hash', async () => {
      prisma.user.findMany.mockResolvedValue([]);

      await service.findAll({ page: 3, limit: 10 });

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

    it('maps quick tabs to where clauses (executives = current term holders)', async () => {
      prisma.user.findMany.mockResolvedValue([]);

      await service.findAll({ tab: 'executives' });

      const where = prisma.user.findMany.mock.calls[0][0].where;
      expect(where.AND).toContainEqual({
        member: { executiveTerms: { some: { isCurrent: true } } },
      });
    });

    it('searches account fields and the linked member identifiers', async () => {
      prisma.user.findMany.mockResolvedValue([]);

      await service.findAll({ search: 'UEB09' });

      const where = prisma.user.findMany.mock.calls[0][0].where;
      const searchClause = where.AND[0];
      expect(JSON.stringify(searchClause)).toContain('indexNumber');
      expect(JSON.stringify(searchClause)).toContain('email');
    });

    it('sorts by the requested field and returns tab counts in meta', async () => {
      prisma.user.findMany.mockResolvedValue([]);
      prisma.user.count.mockResolvedValue(5);
      prisma.user.groupBy.mockResolvedValue([
        { role: 'ADMIN', _count: { _all: 2 } },
        { role: 'MEMBER', _count: { _all: 3 } },
      ]);

      const result = await service.findAll({ sortBy: 'email', order: 'asc' });

      expect(prisma.user.findMany.mock.calls[0][0].orderBy).toEqual({
        email: 'asc',
      });
      expect(result.meta.counts).toMatchObject({
        admins: 2,
        members: 3,
        patrons: 0,
      });
    });
  });

  describe('create (staff accounts)', () => {
    it('creates a PATRON by default with no member link and hashes the password', async () => {
      prisma.user.findUnique.mockResolvedValue(null); // email free
      prisma.user.create.mockResolvedValue({
        id: 'p1',
        email: 'patron@school.edu',
        role: 'PATRON',
        memberId: null,
      });

      const result = await service.create(
        {
          email: 'patron@school.edu',
          userName: 'Staff Patron',
          password: 'StrongPw1!',
        },
        activeUser,
        req,
      );

      const data = prisma.user.create.mock.calls[0][0].data;
      expect(data.role).toBe('PATRON');
      expect(data.memberId).toBeUndefined();
      expect(data.password).not.toBe('StrongPw1!'); // bcrypt hash, never plaintext
      // Explicit password = the admin hands it over; no invite email.
      expect(data.resetToken).toBeUndefined();
      expect(mail.send).not.toHaveBeenCalled();
      expect(result).not.toHaveProperty('inviteSent');
    });

    it('emails a set-password invite when no password is supplied', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'p1',
        email: 'x@y.z',
        role: 'PATRON',
      });

      const result = await service.create(
        { email: 'x@y.z', userName: 'Staff' },
        activeUser,
        req,
      );

      // The account gets an invite token (7 days) and an unusable random
      // password — never a plaintext password back to the admin.
      const data = prisma.user.create.mock.calls[0][0].data;
      expect(data.resetToken).toEqual(expect.any(String));
      expect(data.resetTokenExpiry.getTime()).toBeGreaterThan(
        Date.now() + 6 * 24 * 60 * 60 * 1000,
      );
      expect(result).not.toHaveProperty('generatedPassword');
      expect(result.inviteSent).toBe(true);

      // Invite email goes to the new staff member and carries the token link.
      const [to, , html] = mail.send.mock.calls[0] as [string, string, string];
      expect(to).toBe('x@y.z');
      expect(html).toContain(`/reset-password?token=${data.resetToken}`);
    });

    it('reports inviteSent: false when the invite email cannot be sent', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'p1',
        email: 'x@y.z',
        role: 'PATRON',
      });
      mail.send.mockResolvedValue(false);

      const result = await service.create(
        { email: 'x@y.z', userName: 'Staff' },
        activeUser,
        req,
      );

      expect(result.inviteSent).toBe(false);
    });

    it('409s when the email is already taken', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'existing' });

      await expect(
        service.create({ email: 'dup@y.z', userName: 'Dup' }, activeUser, req),
      ).rejects.toThrow('An account with this email already exists.');
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('staff/member exclusivity', () => {
    it.each(['PATRON', 'ADMIN'] as const)(
      'refuses to promote a member-linked account to %s',
      async (role) => {
        prisma.user.findUnique.mockResolvedValue({
          id: 'u1',
          email: 'member@y.z',
          role: 'MEMBER',
          memberId: 'm1',
        });

        await expect(
          service.update('u1', { role }, activeUser, req),
        ).rejects.toThrow(/staff roles/);
        expect(prisma.user.update).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['PATRON', 'p1', 'patron@y.z'],
      ['ADMIN', 'a1', 'admin2@y.z'],
    ] as const)(
      'refuses to attach a member record to a %s account',
      async (role, id, email) => {
        prisma.user.findUnique.mockResolvedValue({
          id,
          email,
          role,
          memberId: null,
        });

        await expect(
          service.update(id, { memberId: 'm1' }, activeUser, req),
        ).rejects.toThrow(/staff roles/);
      },
    );

    it('still allows unlinking while promoting to staff in one call', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'member@y.z',
        role: 'MEMBER',
        memberId: 'm1',
      });
      prisma.user.update.mockResolvedValue({
        id: 'u1',
        role: 'PATRON',
        memberId: null,
      });

      await expect(
        service.update(
          'u1',
          { role: 'PATRON', memberId: null } as never,
          activeUser,
          req,
        ),
      ).resolves.toMatchObject({ role: 'PATRON' });
    });
  });

  describe('lockout guards', () => {
    it('rejects an admin changing their own role', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'admin-1',
        email: 'admin@example.com',
        role: 'ADMIN',
      });

      await expect(
        service.update('admin-1', { role: 'MEMBER' } as never, activeUser, req),
      ).rejects.toThrow('You cannot change your own role.');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('rejects an admin deleting their own account', async () => {
      await expect(service.remove('admin-1', activeUser, req)).rejects.toThrow(
        'You cannot delete your own account.',
      );
      expect(prisma.user.delete).not.toHaveBeenCalled();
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
