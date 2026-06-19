import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogQueryDto } from './dto/audit-log-query.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async createLog(
    action: string,
    entity: string,
    userId?: string,
    entityId?: string,
    description?: string,
    metadata?: unknown,
    tx?: Prisma.TransactionClient, // Upgrade: Allows this method to participate in external transactions
  ) {
    // If an external transaction client is provided, use it. Otherwise, use the default Prisma client.
    const client = tx || this.prisma;

    return client.auditLog.create({
      data: {
        action,
        entity,
        userId,
        entityId,
        description,
        metadata: metadata as Prisma.InputJsonValue,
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
            user: {
              email: {
                contains: search,
                mode: 'insensitive',
              },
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
