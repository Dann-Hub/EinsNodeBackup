import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';

import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';

@Injectable()
export class AnnouncementsService {
  private readonly logger = new Logger(AnnouncementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private canPublish(actor?: AuthUser): boolean {
    return actor?.permissions?.includes('announcements.publish') ?? false;
  }

  private logAudit(
    action: string,
    actor: AuthUser | undefined,
    entityId: string,
    description: string,
    snapshots?: { before?: unknown; after?: unknown },
    req?: Request,
  ) {
    void this.auditLogs
      .createLog(
        action,
        'ANNOUNCEMENT',
        actor,
        entityId,
        description,
        snapshots,
        req,
      )
      .catch((err: unknown) =>
        this.logger.error('Audit Log failed', String(err)),
      );
  }

  async create(dto: CreateAnnouncementDto, actor?: AuthUser, req?: Request) {
    // Drafting and publishing are separate rights: without
    // announcements.publish the announcement always lands as a draft,
    // whatever the request asked for (the DB default is published: true).
    const data = this.canPublish(actor) ? dto : { ...dto, published: false };

    const announcement = await this.prisma.announcement.create({
      data,
    });

    this.logger.log(`Announcement created: ${announcement.id}`);

    this.logAudit(
      'CREATE',
      actor,
      announcement.id,
      `Created announcement "${announcement.title}"${announcement.published ? '' : ' (draft)'}`,
      { after: announcement },
      req,
    );

    return announcement;
  }

  async findAll() {
    return this.prisma.announcement.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string) {
    const announcement = await this.prisma.announcement.findUnique({
      where: { id },
    });

    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }

    return announcement;
  }

  async update(
    id: string,
    dto: UpdateAnnouncementDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    // Check if it exists first to ensure a clean 404 is thrown if not found
    const before = await this.findOne(id);

    // Content edits only need announcements.create; flipping the published
    // flag needs announcements.publish, so strip it for draft-only editors.
    const data = { ...dto };
    if (!this.canPublish(actor)) {
      delete data.published;
    }

    const updated = await this.prisma.announcement.update({
      where: { id },
      data,
    });

    this.logger.log(`Announcement updated: ${id}`);

    this.logAudit(
      'UPDATE',
      actor,
      id,
      `Updated announcement "${updated.title}"`,
      { before, after: updated },
      req,
    );

    return updated;
  }

  async remove(id: string, actor?: AuthUser, req?: Request) {
    // Check if it exists first to ensure a clean 404 is thrown if not found
    const before = await this.findOne(id);

    const deleted = await this.prisma.announcement.delete({
      where: { id },
    });

    this.logger.log(`Announcement deleted: ${id}`);

    this.logAudit(
      'DELETE',
      actor,
      id,
      `Deleted announcement "${before.title}"`,
      { before },
      req,
    );

    return deleted;
  }

  async getPublished() {
    return this.prisma.announcement.findMany({
      where: {
        published: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
