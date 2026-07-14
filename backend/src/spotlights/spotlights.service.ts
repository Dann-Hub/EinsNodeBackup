import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { SpotlightType } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

import { UpsertSpotlightDto } from './dto/upsert-spotlight.dto';

@Injectable()
export class SpotlightsService {
  private readonly logger = new Logger(SpotlightsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly storage: StorageService,
  ) {}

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
        'SPOTLIGHT',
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

  // PUBLIC: every published spotlight (at most one per type)
  getPublished() {
    return this.prisma.spotlight.findMany({
      where: { published: true },
      orderBy: { type: 'asc' },
    });
  }

  findAll() {
    return this.prisma.spotlight.findMany({ orderBy: { type: 'asc' } });
  }

  // One row per type, so writes are upserts rather than accumulating rows.
  async upsert(
    type: SpotlightType,
    dto: UpsertSpotlightDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const before = await this.prisma.spotlight.findUnique({ where: { type } });

    const spotlight = await this.prisma.spotlight.upsert({
      where: { type },
      create: { type, ...dto },
      update: dto,
    });

    this.logger.log(`Spotlight upserted: ${type}`);
    this.logAudit(
      before ? 'UPDATE' : 'CREATE',
      actor,
      spotlight.id,
      `${before ? 'Updated' : 'Created'} ${type} spotlight ("${spotlight.name}")`,
      { before: before ?? undefined, after: spotlight },
      req,
    );

    return spotlight;
  }

  async setPhoto(
    type: SpotlightType,
    file: Express.Multer.File,
    actor?: AuthUser,
    req?: Request,
  ) {
    const existing = await this.prisma.spotlight.findUnique({
      where: { type },
    });
    if (!existing) {
      throw new NotFoundException(
        `No ${type} spotlight exists yet — create it before uploading a photo`,
      );
    }

    // Card-sized portrait — store a single ~800px AVIF rendition.
    const url = await this.storage.uploadOptimizedImage(
      file.buffer,
      file.mimetype,
      file.originalname,
      'spotlights',
      800,
    );
    const updated = await this.prisma.spotlight.update({
      where: { type },
      data: { photoUrl: url },
    });

    this.logAudit(
      'UPDATE',
      actor,
      updated.id,
      `Updated ${type} spotlight photo`,
      { before: existing, after: updated },
      req,
    );

    return updated;
  }
}
