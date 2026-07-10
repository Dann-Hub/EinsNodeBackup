import { NotFoundException } from '@nestjs/common';
import { AnnouncementsService } from './announcements.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';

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

  const announcement = {
    id: 'ann-1',
    title: 'Welcome Week',
    content: 'Details inside',
    published: true,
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
    service = new AnnouncementsService(prisma as unknown as PrismaService);
  });

  it('create persists the dto as-is', async () => {
    const dto: CreateAnnouncementDto = {
      title: 'Welcome Week',
      content: 'Details inside',
      published: false,
    };
    prisma.announcement.create.mockResolvedValue({ id: 'ann-1', ...dto });

    const result = await service.create(dto);

    expect(prisma.announcement.create).toHaveBeenCalledWith({ data: dto });
    expect(result).toEqual({ id: 'ann-1', ...dto });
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

      const result = await service.update('ann-1', { title: 'Updated' });

      expect(prisma.announcement.findUnique).toHaveBeenCalledWith({
        where: { id: 'ann-1' },
      });
      expect(prisma.announcement.update).toHaveBeenCalledWith({
        where: { id: 'ann-1' },
        data: { title: 'Updated' },
      });
      expect(result).toBe(updated);
    });

    it('throws NotFoundException and does not update a missing announcement', async () => {
      prisma.announcement.findUnique.mockResolvedValue(null);

      await expect(
        service.update('missing', { title: 'Updated' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.announcement.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('checks existence then deletes', async () => {
      prisma.announcement.findUnique.mockResolvedValue(announcement);
      prisma.announcement.delete.mockResolvedValue(announcement);

      const result = await service.remove('ann-1');

      expect(prisma.announcement.delete).toHaveBeenCalledWith({
        where: { id: 'ann-1' },
      });
      expect(result).toBe(announcement);
    });

    it('throws NotFoundException and does not delete a missing announcement', async () => {
      prisma.announcement.findUnique.mockResolvedValue(null);

      await expect(service.remove('missing')).rejects.toBeInstanceOf(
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
