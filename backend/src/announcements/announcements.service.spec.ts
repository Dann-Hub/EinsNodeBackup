import { NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AnnouncementsService } from './announcements.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

describe('AnnouncementsService', () => {
  let service: AnnouncementsService;
  let prisma: {
    announcement: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };
  let auditLogs: { createLog: jest.Mock };

  const announcement = {
    id: 'ann-1',
    title: 'Welcome Week',
    content: 'Details inside',
    published: true,
  };

  // Actors as PermissionsGuard attaches them to request.user
  const publisher: AuthUser = {
    id: 'u-1',
    email: 'pro@eins.org',
    role: UserRole.MEMBER,
    permissions: ['announcements.create', 'announcements.publish'],
    positions: ['Public Relations Officer'],
  };
  const draftOnly: AuthUser = {
    id: 'u-2',
    email: 'wc@eins.org',
    role: UserRole.MEMBER,
    permissions: ['announcements.create'],
    positions: ['Women Commissioner'],
  };

  beforeEach(() => {
    prisma = {
      announcement: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    service = new AnnouncementsService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
    );
  });

  describe('create', () => {
    it('persists the dto as-is for a caller with announcements.publish', async () => {
      const dto: CreateAnnouncementDto = {
        title: 'Welcome Week',
        content: 'Details inside',
        published: true,
      };
      prisma.announcement.create.mockResolvedValue({ id: 'ann-1', ...dto });

      const result = await service.create(dto, publisher);

      expect(prisma.announcement.create).toHaveBeenCalledWith({ data: dto });
      expect(result).toEqual({ id: 'ann-1', ...dto });
    });

    it('forces published=false for a caller without announcements.publish', async () => {
      const dto: CreateAnnouncementDto = {
        title: 'Welcome Week',
        content: 'Details inside',
        published: true,
      };
      prisma.announcement.create.mockResolvedValue({
        id: 'ann-1',
        ...dto,
        published: false,
      });

      await service.create(dto, draftOnly);

      expect(prisma.announcement.create).toHaveBeenCalledWith({
        data: { ...dto, published: false },
      });
    });

    it('audit-logs the creation with the actor', async () => {
      prisma.announcement.create.mockResolvedValue(announcement);

      await service.create(
        { title: announcement.title, content: announcement.content },
        publisher,
      );

      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'CREATE',
        'ANNOUNCEMENT',
        publisher,
        announcement.id,
        expect.stringContaining(announcement.title),
        expect.anything(),
        undefined,
      );
    });
  });

  it('findAll returns announcements newest first', async () => {
    prisma.announcement.findMany.mockResolvedValue([announcement]);

    const result = await service.findAll();

    expect(prisma.announcement.findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
    });
    expect(result).toEqual([announcement]);
  });

  describe('findOne', () => {
    it('returns the announcement when it exists', async () => {
      prisma.announcement.findUnique.mockResolvedValue(announcement);

      const result = await service.findOne('ann-1');

      expect(prisma.announcement.findUnique).toHaveBeenCalledWith({
        where: { id: 'ann-1' },
      });
      expect(result).toBe(announcement);
    });

    it('throws NotFoundException when it does not exist', async () => {
      prisma.announcement.findUnique.mockResolvedValue(null);

      await expect(service.findOne('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('checks existence then updates', async () => {
      prisma.announcement.findUnique.mockResolvedValue(announcement);
      const updated = { ...announcement, title: 'Updated' };
      prisma.announcement.update.mockResolvedValue(updated);

      const result = await service.update(
        'ann-1',
        { title: 'Updated' },
        publisher,
      );

      expect(prisma.announcement.findUnique).toHaveBeenCalledWith({
        where: { id: 'ann-1' },
      });
      expect(prisma.announcement.update).toHaveBeenCalledWith({
        where: { id: 'ann-1' },
        data: { title: 'Updated' },
      });
      expect(result).toBe(updated);
    });

    it('lets a publisher flip the published flag', async () => {
      prisma.announcement.findUnique.mockResolvedValue(announcement);
      prisma.announcement.update.mockResolvedValue({
        ...announcement,
        published: false,
      });

      await service.update('ann-1', { published: false }, publisher);

      expect(prisma.announcement.update).toHaveBeenCalledWith({
        where: { id: 'ann-1' },
        data: { published: false },
      });
    });

    it('strips the published flag for a draft-only editor', async () => {
      prisma.announcement.findUnique.mockResolvedValue(announcement);
      prisma.announcement.update.mockResolvedValue(announcement);

      await service.update(
        'ann-1',
        { title: 'Edited', published: true },
        draftOnly,
      );

      expect(prisma.announcement.update).toHaveBeenCalledWith({
        where: { id: 'ann-1' },
        data: { title: 'Edited' },
      });
    });

    it('throws NotFoundException and does not update a missing announcement', async () => {
      prisma.announcement.findUnique.mockResolvedValue(null);

      await expect(
        service.update('missing', { title: 'Updated' }, publisher),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.announcement.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('checks existence then deletes', async () => {
      prisma.announcement.findUnique.mockResolvedValue(announcement);
      prisma.announcement.delete.mockResolvedValue(announcement);

      const result = await service.remove('ann-1', publisher);

      expect(prisma.announcement.delete).toHaveBeenCalledWith({
        where: { id: 'ann-1' },
      });
      expect(result).toBe(announcement);
    });

    it('throws NotFoundException and does not delete a missing announcement', async () => {
      prisma.announcement.findUnique.mockResolvedValue(null);

      await expect(service.remove('missing', publisher)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.announcement.delete).not.toHaveBeenCalled();
    });
  });

  it('getPublished only returns published announcements, newest first', async () => {
    prisma.announcement.findMany.mockResolvedValue([announcement]);

    const result = await service.getPublished();

    expect(prisma.announcement.findMany).toHaveBeenCalledWith({
      where: { published: true },
      orderBy: { createdAt: 'desc' },
    });
    expect(result).toEqual([announcement]);
  });
});
