import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Event } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service'; // <-- 1. Import Audit Logs
import { ActiveUserPayload } from '../common/types/active-user.type';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService, // <-- 3. Inject Audit Logs
    private readonly storage: StorageService,
  ) {}

  // Made async to await the creation and log it
  async create(
    dto: CreateEventDto,
    activeUser: ActiveUserPayload,
  ): Promise<Event> {
    const event = await this.prisma.event.create({
      data: {
        title: dto.title,
        description: dto.description,
        category: dto.category || null,
        excerpt: dto.excerpt || null,
        venue: dto.venue,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : null,
      },
    });

    // 4. Fire Audit Log
    void this.auditLogs
      .createLog(
        'CREATE',
        'EVENT',
        activeUser,
        event.id,
        `Created event: ${event.title}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for event mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(`Event created: ${event.title}`);

    return event;
  }

  findAll(): Promise<Event[]> {
    return this.prisma.event.findMany({
      orderBy: { startDate: 'asc' },
    });
  }

  async findOne(id: string): Promise<Event> {
    const event = await this.prisma.event.findUnique({
      where: { id },
    });

    if (!event) {
      throw new NotFoundException(`Event with ID ${id} not found`);
    }

    return event;
  }

  async update(
    id: string,
    dto: UpdateEventDto,
    activeUser: ActiveUserPayload,
  ): Promise<Event> {
    await this.findOne(id);

    const updatedEvent = await this.prisma.event.update({
      where: { id },
      data: {
        ...dto,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      },
    });

    // 4. Fire Audit Log
    void this.auditLogs
      .createLog(
        'UPDATE',
        'EVENT',
        activeUser,
        updatedEvent.id,
        `Updated event: ${updatedEvent.title}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for event mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(`Event updated: ${updatedEvent.title}`);

    return updatedEvent;
  }

  async uploadThumbnail(
    id: string,
    file: Express.Multer.File,
    activeUser: ActiveUserPayload,
  ): Promise<Event> {
    await this.findOne(id);

    const thumbnailUrl = await this.storage.uploadFile(
      file,
      'event-thumbnails',
    );
    const updatedEvent = await this.prisma.event.update({
      where: { id },
      data: { thumbnailUrl },
    });

    void this.auditLogs
      .createLog(
        'UPDATE',
        'EVENT',
        activeUser,
        updatedEvent.id,
        `Updated thumbnail for event: ${updatedEvent.title}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for event mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(`Thumbnail updated for event: ${updatedEvent.title}`);

    return updatedEvent;
  }

  async remove(id: string, activeUser: ActiveUserPayload): Promise<Event> {
    const event = await this.findOne(id);

    const deletedEvent = await this.prisma.event.delete({ where: { id } });

    // 4. Fire Audit Log
    void this.auditLogs
      .createLog(
        'DELETE',
        'EVENT',
        activeUser,
        id,
        `Deleted event: ${event.title}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for event mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(`Event deleted: ${event.title}`);

    return deletedEvent;
  }

  getUpcoming(): Promise<Event[]> {
    return this.prisma.event.findMany({
      where: { startDate: { gte: new Date() } },
      orderBy: { startDate: 'asc' },
    });
  }

  getPast(): Promise<Event[]> {
    return this.prisma.event.findMany({
      where: { startDate: { lt: new Date() } },
      orderBy: { startDate: 'desc' },
    });
  }

  // Public hero counts: events in the current calendar year + upcoming.
  async getPublicStats(): Promise<{ thisYear: number; upcoming: number }> {
    const now = new Date();
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    const [thisYear, upcoming] = await Promise.all([
      this.prisma.event.count({ where: { startDate: { gte: startOfYear } } }),
      this.prisma.event.count({ where: { startDate: { gte: now } } }),
    ]);
    return { thisYear, upcoming };
  }

  async getStats(): Promise<{
    totalEvents: number;
    upcomingEvents: number;
    pastEvents: number;
    thisMonthEvents: number;
  }> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [totalEvents, upcomingEvents, pastEvents, thisMonthEvents] =
      await Promise.all([
        this.prisma.event.count(),
        this.prisma.event.count({ where: { startDate: { gte: now } } }),
        this.prisma.event.count({ where: { startDate: { lt: now } } }),
        this.prisma.event.count({
          where: { startDate: { gte: startOfMonth } },
        }),
      ]);

    return {
      totalEvents,
      upcomingEvents,
      pastEvents,
      thisMonthEvents,
    };
  }
}
