import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';

import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

import { CreateGalleryItemDto } from './dto/create-gallery-item.dto';
import { UpdateGalleryItemDto } from './dto/update-gallery-item.dto';

@Injectable()
export class GalleryService {
  private readonly logger = new Logger(GalleryService.name);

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
        'GALLERY_ITEM',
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

  // PUBLIC: gallery grid — admin-defined order first, newest first within a rank
  findAll() {
    return this.prisma.galleryItem.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async create(
    dto: CreateGalleryItemDto,
    file: Express.Multer.File,
    actor?: AuthUser,
    req?: Request,
  ) {
    const imageUrl = await this.storage.uploadFile(file, 'gallery');
    const item = await this.prisma.galleryItem.create({
      data: { ...dto, imageUrl },
    });

    this.logger.log(`Gallery item created: ${item.id}`);
    this.logAudit(
      'CREATE',
      actor,
      item.id,
      `Added gallery photo "${item.caption}"`,
      { after: item },
      req,
    );

    return item;
  }

  async update(
    id: string,
    dto: UpdateGalleryItemDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const before = await this.prisma.galleryItem.findUnique({ where: { id } });
    if (!before) {
      throw new NotFoundException(`Gallery item ${id} not found`);
    }

    const updated = await this.prisma.galleryItem.update({
      where: { id },
      data: dto,
    });

    this.logAudit(
      'UPDATE',
      actor,
      id,
      `Updated gallery photo "${updated.caption}"`,
      { before, after: updated },
      req,
    );

    return updated;
  }

  async remove(id: string, actor?: AuthUser, req?: Request) {
    const before = await this.prisma.galleryItem.findUnique({ where: { id } });
    if (!before) {
      throw new NotFoundException(`Gallery item ${id} not found`);
    }

    // The GCS object is left in place (no delete API on StorageService);
    // only the listing row is removed.
    await this.prisma.galleryItem.delete({ where: { id } });

    this.logAudit(
      'DELETE',
      actor,
      id,
      `Removed gallery photo "${before.caption}"`,
      { before },
      req,
    );
  }
}
