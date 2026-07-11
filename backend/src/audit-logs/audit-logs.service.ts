import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogQueryDto } from './dto/audit-log-query.dto';
import { Prisma } from '@prisma/client';
import { Request } from 'express';

@Injectable()
export class AuditLogsService {
  private readonly logger = new Logger(AuditLogsService.name);

  constructor(private readonly prisma: PrismaService) {}

  private safeJson(data: unknown): Prisma.InputJsonValue | null {
    if (!data) return null;
    try {
      return JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue;
    } catch (error) {
      this.logger.warn(
        `Failed to safely serialize audit log snapshot: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  async createLog(
    action: string,
    entity: string,
    user?: {
      id?: string;
      email?: string;
      userName?: string | null;
      // Current position titles when the actor is an executive — attached to
      // request.user by PermissionsGuard on @Can()-gated routes.
      positions?: string[] | null;
    } | null,
    entityId?: string,
    description?: string,
    snapshots?: { before?: unknown; after?: unknown },
    req?: Request,
    tx?: Prisma.TransactionClient,
    fallbackMember?: {
      id?: string;
      email?: string | null;
      firstName?: string;
      otherNames?: string | null;
      lastName?: string;
      name?: string;
    },
  ) {
    const client = tx || this.prisma;

    const ipAddress =
      req?.headers?.['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
      req?.socket?.remoteAddress ||
      '0.0.0.0';

    const userAgent = req?.headers?.['user-agent'] || 'Unknown';

    // --- THE FIX IS HERE ---
    // Strictly use user.id OR null. Never use the member's ID here!
    const finalUserId = user?.id || null;

    // It is safe to use the member's email for the text field
    const finalUserEmail =
      user?.email || fallbackMember?.email || 'SYSTEM/PUBLIC';

    // It is safe to use the member's name for the text field
    let finalUserName = user?.userName || user?.email?.split('@')[0];

    if (!finalUserName && fallbackMember) {
      const fallbackFullName = [
        fallbackMember.firstName,
        fallbackMember.otherNames,
        fallbackMember.lastName,
      ]
        .filter(Boolean)
        .join(' ');
      finalUserName =
        fallbackMember.name ||
        fallbackFullName ||
        fallbackMember.email?.split('@')[0];
    }

    finalUserName = finalUserName || 'Anonymous Web User';

    // Record the actor's position(s) at the time of the action, both
    // human-readable (userName suffix) and structured (metadata).
    const actorPositions = user?.positions?.length ? user.positions : null;
    if (actorPositions) {
      finalUserName = `${finalUserName} (${actorPositions.join(', ')})`;
    }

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
        userId: finalUserId, // Now strictly database-safe
        userEmail: finalUserEmail,
        userName: finalUserName,
        ...(actorPositions && {
          metadata: { actorPositions },
        }),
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
          { description: { contains: search, mode: 'insensitive' } },
          { userEmail: { contains: search, mode: 'insensitive' } },
          { userName: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: {
          user: {
            select: { id: true, email: true, role: true },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
