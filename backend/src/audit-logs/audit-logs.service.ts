import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogQueryDto } from './dto/audit-log-query.dto';
import { Prisma } from '@prisma/client';
import { Request } from 'express';

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Safely converts complex objects (containing Dates, BigInts, etc.)
   * into clean, JSON-serializable primitives.
   */
  private safeJson(data: any): any {
    if (!data) return null;
    try {
      return JSON.parse(JSON.stringify(data));
    } catch (error) {
      console.warn('Failed to safely serialize audit log snapshot:', error);
      return null;
    }
  }

  async createLog(
    action: string,
    entity: string,
    user: { id?: string; email?: string; userName?: string | null },
    entityId?: string, // 4th: string (matches old calls)
    description?: string, // 5th: string (matches old calls)
    snapshots?: { before?: any; after?: any }, // 6th: object (matches old calls)
    req?: Request, // 7th: Now safely optional at the end
    tx?: Prisma.TransactionClient, // 8th
  ) {
    const client = tx || this.prisma;

    // Defensively extract IP Address
    const ipAddress =
      req?.headers?.['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
      req?.socket?.remoteAddress ||
      '0.0.0.0';

    const userAgent = req?.headers?.['user-agent'] || 'Unknown';

    const userName = user?.userName || user?.email?.split('@')[0] || 'N/A';

    return client.auditLog.create({
      data: {
        action,
        entity,
        entityId,
        description,
        ipAddress,
        userAgent,
        beforeState: this.safeJson(snapshots?.before) as Prisma.InputJsonValue,
        afterState: this.safeJson(snapshots?.after) as Prisma.InputJsonValue,
        userId: user?.id || null,
        userEmail: user?.email || 'N/A',
        userName: userName,
      },
    });
  }

  async findAll(query: AuditLogQueryDto) {
    const { page = 1, limit = 20, action, entity, search } = query;

    const where: Prisma.AuditLogWhereInput = {
      ...(action && { action }),
      ...(entity && { entity }),

      ...(search && {
        OR: [
          {
            description: {
              contains: search,
              mode: 'insensitive',
            },
          },
          {
            userEmail: {
              contains: search,
              mode: 'insensitive',
            },
          },
          {
            userName: {
              contains: search,
              mode: 'insensitive',
            },
          },
        ],
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              role: true,
            },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: {
          createdAt: 'desc',
        },
      }),
      this.prisma.auditLog.count({
        where,
      }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
