import { NotFoundException } from '@nestjs/common';
import { EventsService } from './events.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import { ActiveUserPayload } from '../common/types/active-user.type';
import { CreateEventDto } from './dto/create-event.dto';

// Waits for microtasks so fire-and-forget audit-log promises settle.
const flushPromises = () => new Promise(process.nextTick);

describe('EventsService', () => {
  let service: EventsService;
  let prisma: {
    event: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
    };
  };
  let auditLogs: { createLog: jest.Mock };
  let storage: { uploadFile: jest.Mock };

  const activeUser = {
    id: 'admin-1',
    email: 'admin@example.com',
  } as ActiveUserPayload;

  const event = {
    id: 'event-1',
    title: 'General Meeting',
    description: 'Agenda inside',
    venue: 'Main Hall',
    startDate: new Date('2026-08-01T10:00:00.000Z'),
    endDate: new Date('2026-08-01T12:00:00.000Z'),
  };

  beforeEach(() => {
    prisma = {
      event: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    storage = { uploadFile: jest.fn() };
    service = new EventsService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
      storage as unknown as StorageService,
    );
  });

  describe('create', () => {
    const dto: CreateEventDto = {
      title: 'General Meeting',
      description: 'Agenda inside',
      venue: 'Main Hall',
      startDate: '2026-08-01T10:00:00.000Z',
      endDate: '2026-08-01T12:00:00.000Z',
    };

    it('converts ISO date strings to Date objects and creates the event', async () => {
      prisma.event.create.mockResolvedValue(event);

      const result = await service.create(dto, activeUser);

      expect(prisma.event.create).toHaveBeenCalledWith({
        data: {
          title: dto.title,
          description: dto.description,
          category: null,
          excerpt: null,
          venue: dto.venue,
          startDate: new Date('2026-08-01T10:00:00.000Z'),
          endDate: new Date('2026-08-01T12:00:00.000Z'),
        },
      });
      expect(result).toBe(event);
    });

    it('stores a null endDate when the dto omits it', async () => {
      prisma.event.create.mockResolvedValue({ ...event, endDate: null });

      await service.create({ ...dto, endDate: undefined }, activeUser);

      expect(prisma.event.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ endDate: null }),
      });
    });

    it('fires a CREATE/EVENT audit log', async () => {
      prisma.event.create.mockResolvedValue(event);

      await service.create(dto, activeUser);
      await flushPromises();

      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'CREATE',
        'EVENT',
        activeUser,
        event.id,
        `Created event: ${event.title}`,
      );
    });

    it('still resolves when the audit log rejects', async () => {
      prisma.event.create.mockResolvedValue(event);
      auditLogs.createLog.mockRejectedValue(new Error('audit down'));
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      await expect(service.create(dto, activeUser)).resolves.toBe(event);
      await flushPromises();

      consoleSpy.mockRestore();
    });
  });

  it('findAll returns events ordered by startDate ascending', async () => {
    prisma.event.findMany.mockResolvedValue([event]);

    const result = await service.findAll();

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      orderBy: { startDate: 'asc' },
    });
    expect(result).toEqual([event]);
  });

  describe('findOne', () => {
    it('returns the event when it exists', async () => {
      prisma.event.findUnique.mockResolvedValue(event);

      const result = await service.findOne('event-1');

      expect(prisma.event.findUnique).toHaveBeenCalledWith({
        where: { id: 'event-1' },
      });
      expect(result).toBe(event);
    });

    it('throws NotFoundException when it does not exist', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(service.findOne('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(service.findOne('missing')).rejects.toThrow(
        'Event with ID missing not found',
      );
    });
  });

  describe('update', () => {
    it('converts provided ISO dates and leaves omitted dates untouched', async () => {
      prisma.event.findUnique.mockResolvedValue(event);
      const updated = { ...event, title: 'Updated' };
      prisma.event.update.mockResolvedValue(updated);

      const result = await service.update(
        'event-1',
        { title: 'Updated', startDate: '2026-09-01T10:00:00.000Z' },
        activeUser,
      );

      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: 'event-1' },
        data: {
          title: 'Updated',
          startDate: new Date('2026-09-01T10:00:00.000Z'),
          endDate: undefined,
        },
      });
      expect(result).toBe(updated);
    });

    it('fires an UPDATE/EVENT audit log', async () => {
      prisma.event.findUnique.mockResolvedValue(event);
      const updated = { ...event, title: 'Updated' };
      prisma.event.update.mockResolvedValue(updated);

      await service.update('event-1', { title: 'Updated' }, activeUser);
      await flushPromises();

      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'UPDATE',
        'EVENT',
        activeUser,
        updated.id,
        `Updated event: ${updated.title}`,
      );
    });

    it('throws NotFoundException and does not update a missing event', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        service.update('missing', { title: 'Updated' }, activeUser),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.event.update).not.toHaveBeenCalled();
      expect(auditLogs.createLog).not.toHaveBeenCalled();
    });

    it('still resolves when the audit log rejects', async () => {
      prisma.event.findUnique.mockResolvedValue(event);
      prisma.event.update.mockResolvedValue(event);
      auditLogs.createLog.mockRejectedValue(new Error('audit down'));
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      await expect(
        service.update('event-1', { title: 'Updated' }, activeUser),
      ).resolves.toBe(event);
      await flushPromises();

      consoleSpy.mockRestore();
    });
  });

  describe('uploadThumbnail', () => {
    const file = {
      originalname: 'banner.png',
      mimetype: 'image/png',
      buffer: Buffer.from('img'),
    } as Express.Multer.File;

    it('uploads to the event-thumbnails folder and stores the URL', async () => {
      prisma.event.findUnique.mockResolvedValue(event);
      const updated = { ...event, thumbnailUrl: 'https://cdn/event.png' };
      prisma.event.update.mockResolvedValue(updated);
      storage.uploadFile.mockResolvedValue('https://cdn/event.png');

      const result = await service.uploadThumbnail('event-1', file, activeUser);

      expect(storage.uploadFile).toHaveBeenCalledWith(file, 'event-thumbnails');
      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: 'event-1' },
        data: { thumbnailUrl: 'https://cdn/event.png' },
      });
      expect(result).toBe(updated);
    });

    it('fires an UPDATE/EVENT audit log', async () => {
      prisma.event.findUnique.mockResolvedValue(event);
      const updated = { ...event, thumbnailUrl: 'https://cdn/event.png' };
      prisma.event.update.mockResolvedValue(updated);
      storage.uploadFile.mockResolvedValue('https://cdn/event.png');

      await service.uploadThumbnail('event-1', file, activeUser);
      await flushPromises();

      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'UPDATE',
        'EVENT',
        activeUser,
        updated.id,
        `Updated thumbnail for event: ${updated.title}`,
      );
    });

    it('throws NotFoundException and does not upload for a missing event', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        service.uploadThumbnail('missing', file, activeUser),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(storage.uploadFile).not.toHaveBeenCalled();
      expect(prisma.event.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('checks existence, deletes, and fires a DELETE/EVENT audit log', async () => {
      prisma.event.findUnique.mockResolvedValue(event);
      prisma.event.delete.mockResolvedValue(event);

      const result = await service.remove('event-1', activeUser);
      await flushPromises();

      expect(prisma.event.delete).toHaveBeenCalledWith({
        where: { id: 'event-1' },
      });
      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'DELETE',
        'EVENT',
        activeUser,
        'event-1',
        `Deleted event: ${event.title}`,
      );
      expect(result).toBe(event);
    });

    it('throws NotFoundException and does not delete a missing event', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        service.remove('missing', activeUser),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.event.delete).not.toHaveBeenCalled();
      expect(auditLogs.createLog).not.toHaveBeenCalled();
    });

    it('still resolves when the audit log rejects', async () => {
      prisma.event.findUnique.mockResolvedValue(event);
      prisma.event.delete.mockResolvedValue(event);
      auditLogs.createLog.mockRejectedValue(new Error('audit down'));
      const consoleSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      await expect(service.remove('event-1', activeUser)).resolves.toBe(event);
      await flushPromises();

      consoleSpy.mockRestore();
    });
  });

  it('getUpcoming filters startDate >= now, soonest first', async () => {
    prisma.event.findMany.mockResolvedValue([event]);

    const result = await service.getUpcoming();

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      where: { startDate: { gte: expect.any(Date) } },
      orderBy: { startDate: 'asc' },
    });
    expect(result).toEqual([event]);
  });

  it('getPast filters startDate < now, most recent first', async () => {
    prisma.event.findMany.mockResolvedValue([event]);

    const result = await service.getPast();

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      where: { startDate: { lt: expect.any(Date) } },
      orderBy: { startDate: 'desc' },
    });
    expect(result).toEqual([event]);
  });

  describe('getStats', () => {
    it('aggregates total, upcoming, past, and this-month counts', async () => {
      prisma.event.count
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(6)
        .mockResolvedValueOnce(2);

      const result = await service.getStats();

      expect(result).toEqual({
        totalEvents: 10,
        upcomingEvents: 4,
        pastEvents: 6,
        thisMonthEvents: 2,
      });
      expect(prisma.event.count).toHaveBeenCalledTimes(4);
      expect(prisma.event.count).toHaveBeenNthCalledWith(1);
      expect(prisma.event.count).toHaveBeenNthCalledWith(2, {
        where: { startDate: { gte: expect.any(Date) } },
      });
      expect(prisma.event.count).toHaveBeenNthCalledWith(3, {
        where: { startDate: { lt: expect.any(Date) } },
      });
      expect(prisma.event.count).toHaveBeenNthCalledWith(4, {
        where: { startDate: { gte: expect.any(Date) } },
      });
    });

    it('scopes the this-month count to the start of the current month', async () => {
      prisma.event.count.mockResolvedValue(0);

      await service.getStats();

      const thisMonthArg = prisma.event.count.mock.calls[3][0] as {
        where: { startDate: { gte: Date } };
      };
      const startOfMonth = thisMonthArg.where.startDate.gte;
      const now = new Date();
      expect(startOfMonth.getFullYear()).toBe(now.getFullYear());
      expect(startOfMonth.getMonth()).toBe(now.getMonth());
      expect(startOfMonth.getDate()).toBe(1);
    });
  });
});
