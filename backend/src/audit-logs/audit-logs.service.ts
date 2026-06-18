import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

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
  ) {
    return this.prisma.auditLog.create({
      data: {
        action,
        entity,
        userId,
        entityId,
        description,
        metadata: metadata as object | undefined,
      },
    });
  }

  async findAll() {
    return this.prisma.auditLog.findMany({
      include: {
        user: {
          select: {
            id: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
