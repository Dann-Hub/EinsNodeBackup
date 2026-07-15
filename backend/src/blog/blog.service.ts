import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';

@Injectable()
export class BlogService {
  private readonly logger = new Logger(BlogService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly storage: StorageService,
  ) {}

  // Streams an editor media file to GCS (folder: blog-media) and returns a
  // descriptor the rich-text editor embeds. Originals are kept as-is — a post
  // can hold video/audio/PDF, not just images, so no optimization pass here.
  async uploadMedia(file: Express.Multer.File) {
    const url = await this.storage.uploadFile(file, 'blog-media');
    return {
      key: url,
      name: file.originalname,
      size: file.size,
      type: file.mimetype,
      url,
    };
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
        'BLOG_POST',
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

  private slugify(title: string): string {
    return (
      title
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .slice(0, 80) || 'post'
    );
  }

  // Guarantee a unique slug, ignoring the row being updated (excludeId).
  private async uniqueSlug(base: string, excludeId?: string): Promise<string> {
    const root = this.slugify(base);
    let candidate = root;
    let n = 1;
    // Small loop — collisions are rare; each check is an indexed unique lookup.
    while (true) {
      const existing = await this.prisma.blogPost.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if (!existing || existing.id === excludeId) return candidate;
      n += 1;
      candidate = `${root}-${n}`;
    }
  }

  async create(dto: CreateBlogPostDto, actor?: AuthUser, req?: Request) {
    const slug = await this.uniqueSlug(dto.title);
    const published = dto.published ?? false;
    const post = await this.prisma.blogPost.create({
      data: {
        title: dto.title,
        slug,
        excerpt: dto.excerpt ?? null,
        content: dto.content as Prisma.InputJsonValue,
        coverImage: dto.coverImage ?? null,
        published,
        publishedAt: published ? new Date() : null,
      },
    });

    this.logger.log(`Blog post created: ${post.id}`);
    this.logAudit(
      'CREATE',
      actor,
      post.id,
      `Created blog post "${post.title}"`,
      { after: post },
      req,
    );

    return post;
  }

  // Admin list — includes drafts, newest first.
  findAll() {
    return this.prisma.blogPost.findMany({
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  // PUBLIC: published posts only, most recently published first.
  getPublished() {
    return this.prisma.blogPost.findMany({
      where: { published: true },
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }],
    });
  }

  async getBySlug(slug: string) {
    const post = await this.prisma.blogPost.findUnique({ where: { slug } });
    if (!post || !post.published) {
      throw new NotFoundException(`Blog post "${slug}" not found`);
    }
    return post;
  }

  async findOne(id: string) {
    const post = await this.prisma.blogPost.findUnique({ where: { id } });
    if (!post) throw new NotFoundException(`Blog post ${id} not found`);
    return post;
  }

  async update(
    id: string,
    dto: UpdateBlogPostDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const before = await this.findOne(id);

    const data: Prisma.BlogPostUpdateInput = {};
    if (dto.title !== undefined) {
      data.title = dto.title;
      data.slug = await this.uniqueSlug(dto.title, id);
    }
    if (dto.excerpt !== undefined) data.excerpt = dto.excerpt ?? null;
    if (dto.content !== undefined)
      data.content = dto.content as Prisma.InputJsonValue;
    if (dto.coverImage !== undefined) data.coverImage = dto.coverImage ?? null;
    if (dto.published !== undefined) {
      data.published = dto.published;
      // Stamp publishedAt the first time a post goes live; keep it thereafter.
      if (dto.published && !before.publishedAt) data.publishedAt = new Date();
    }

    const updated = await this.prisma.blogPost.update({ where: { id }, data });

    this.logAudit(
      'UPDATE',
      actor,
      id,
      `Updated blog post "${updated.title}"`,
      { before, after: updated },
      req,
    );

    return updated;
  }

  async remove(id: string, actor?: AuthUser, req?: Request) {
    const before = await this.findOne(id);
    await this.prisma.blogPost.delete({ where: { id } });

    this.logAudit(
      'DELETE',
      actor,
      id,
      `Deleted blog post "${before.title}"`,
      { before },
      req,
    );
  }
}
