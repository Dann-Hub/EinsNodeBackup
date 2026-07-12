import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';

import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

import { CreateGalleryItemDto } from './dto/create-gallery-item.dto';
import { UpdateGalleryItemDto } from './dto/update-gallery-item.dto';
import { CreateGalleryCollectionDto } from './dto/create-gallery-collection.dto';
import { UpdateGalleryCollectionDto } from './dto/update-gallery-collection.dto';

const itemsOrder = [
  { sortOrder: 'asc' as const },
  { createdAt: 'asc' as const },
];
const collectionsOrder = [
  { sortOrder: 'asc' as const },
  { eventDate: 'desc' as const },
  { createdAt: 'desc' as const },
];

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
    entityType = 'GALLERY_ITEM',
  ) {
    void this.auditLogs
      .createLog(
        action,
        entityType,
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

  // PUBLIC: the /gallery collections index — published only, cover falls back
  // to the collection's first photo
  async findCollections() {
    const collections = await this.prisma.galleryCollection.findMany({
      where: { published: true },
      orderBy: collectionsOrder,
      include: {
        items: { orderBy: itemsOrder, take: 1, select: { imageUrl: true } },
        _count: { select: { items: true } },
      },
    });
    return collections.map(({ items, _count, ...c }) => ({
      ...c,
      coverImageUrl: c.coverImageUrl ?? items[0]?.imageUrl ?? null,
      photoCount: _count.items,
    }));
  }

  // PUBLIC: one collection with all of its photos, for /gallery/[slug]
  async findCollectionBySlug(slug: string) {
    const collection = await this.prisma.galleryCollection.findFirst({
      where: { slug, published: true },
      include: { items: { orderBy: itemsOrder } },
    });
    if (!collection) {
      throw new NotFoundException(`Gallery collection "${slug}" not found`);
    }
    return {
      ...collection,
      coverImageUrl:
        collection.coverImageUrl ?? collection.items[0]?.imageUrl ?? null,
    };
  }

  // ADMIN: every collection (drafts included) with photo counts
  async findCollectionsAdmin() {
    const collections = await this.prisma.galleryCollection.findMany({
      orderBy: collectionsOrder,
      include: {
        items: { orderBy: itemsOrder, take: 1, select: { imageUrl: true } },
        _count: { select: { items: true } },
      },
    });
    return collections.map(({ items, _count, ...c }) => ({
      ...c,
      coverImageUrl: c.coverImageUrl ?? items[0]?.imageUrl ?? null,
      photoCount: _count.items,
    }));
  }

  private async uniqueSlug(title: string) {
    const base =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-+|-+$)/g, '') || 'collection';
    let slug = base;
    for (let n = 2; ; n++) {
      const clash = await this.prisma.galleryCollection.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!clash) return slug;
      slug = `${base}-${n}`;
    }
  }

  async createCollection(
    dto: CreateGalleryCollectionDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const collection = await this.prisma.galleryCollection.create({
      data: {
        title: dto.title,
        slug: await this.uniqueSlug(dto.title),
        eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
        sortOrder: dto.sortOrder ?? 0,
      },
    });

    this.logger.log(`Gallery collection created: ${collection.id}`);
    this.logAudit(
      'CREATE',
      actor,
      collection.id,
      `Created gallery collection "${collection.title}"`,
      { after: collection },
      req,
      'GALLERY_COLLECTION',
    );

    return collection;
  }

  async updateCollection(
    id: string,
    dto: UpdateGalleryCollectionDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const before = await this.prisma.galleryCollection.findUnique({
      where: { id },
    });
    if (!before) {
      throw new NotFoundException(`Gallery collection ${id} not found`);
    }

    const { eventDate, title, ...rest } = dto;
    const updated = await this.prisma.galleryCollection.update({
      where: { id },
      data: {
        ...rest,
        ...(title !== undefined && { title }),
        ...(eventDate !== undefined && {
          eventDate: eventDate ? new Date(eventDate) : null,
        }),
      },
    });

    this.logAudit(
      'UPDATE',
      actor,
      id,
      `Updated gallery collection "${updated.title}"`,
      { before, after: updated },
      req,
      'GALLERY_COLLECTION',
    );

    return updated;
  }

  async removeCollection(id: string, actor?: AuthUser, req?: Request) {
    const before = await this.prisma.galleryCollection.findUnique({
      where: { id },
      include: { _count: { select: { items: true } } },
    });
    if (!before) {
      throw new NotFoundException(`Gallery collection ${id} not found`);
    }

    // Cascades to the collection's GalleryItem rows; GCS objects are left in
    // place (no delete API on StorageService), matching photo removal.
    await this.prisma.galleryCollection.delete({ where: { id } });

    this.logAudit(
      'DELETE',
      actor,
      id,
      `Removed gallery collection "${before.title}" (${before._count.items} photos)`,
      { before },
      req,
      'GALLERY_COLLECTION',
    );
  }

  async create(
    dto: CreateGalleryItemDto,
    file: Express.Multer.File,
    actor?: AuthUser,
    req?: Request,
  ) {
    if (dto.collectionId) {
      const collection = await this.prisma.galleryCollection.findUnique({
        where: { id: dto.collectionId },
        select: { id: true },
      });
      if (!collection) {
        throw new BadRequestException(
          `Gallery collection ${dto.collectionId} not found`,
        );
      }
    }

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

    if (dto.collectionId) {
      const collection = await this.prisma.galleryCollection.findUnique({
        where: { id: dto.collectionId },
        select: { id: true },
      });
      if (!collection) {
        throw new BadRequestException(
          `Gallery collection ${dto.collectionId} not found`,
        );
      }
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
