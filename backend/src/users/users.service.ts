import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { Request } from 'express';

export interface ActiveUser {
  id: string;
  email: string;
  userName?: string;
  role?: string;
}

// SECURITY: never select `password` (a bcrypt hash) into an API response —
// findAll/findOne used to return the full User row, hash included.
const SAFE_USER_SELECT = {
  id: true,
  email: true,
  userName: true,
  role: true,
  memberId: true,
  photoUrl: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type SafeUser = Prisma.UserGetPayload<{
  select: typeof SAFE_USER_SELECT;
}>;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findAll(page: number, limit: number): Promise<SafeUser[]> {
    return this.prisma.user.findMany({
      select: SAFE_USER_SELECT,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string): Promise<SafeUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: SAFE_USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return user;
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    activeUser: ActiveUser,
    req: Request,
  ): Promise<SafeUser> {
    const beforeState = await this.findOne(id);

    const updatedUser: SafeUser = await this.prisma.user.update({
      where: { id },
      data: dto,
      select: SAFE_USER_SELECT,
    });

    // FIX: Realigned arguments to match the updated createLog signature (req is now 7th)
    void this.auditLogs
      .createLog(
        'UPDATE',
        'USER',
        activeUser,
        id, // entityId (4th)
        `Updated user profile: ${updatedUser.email}`, // description (5th)
        { before: beforeState, after: updatedUser }, // snapshots (6th)
        req, // req (7th)
      )
      .catch((err: unknown) => {
        this.logger.error(
          `Audit log failed for user update ${id}`,
          err instanceof Error ? err.stack : String(err),
        );
      });

    this.logger.log(`User updated: ${updatedUser.email}`);

    return updatedUser;
  }

  async remove(
    id: string,
    activeUser: ActiveUser,
    req: Request,
  ): Promise<void> {
    const user = await this.findOne(id);

    await this.prisma.user.delete({
      where: { id },
    });

    // FIX: Realigned arguments to match the updated createLog signature (req is now 7th)
    void this.auditLogs
      .createLog(
        'DELETE',
        'USER',
        activeUser,
        id, // entityId (4th)
        `Deleted user: ${user.email}`, // description (5th)
        { before: user, after: null }, // snapshots (6th)
        req, // req (7th)
      )
      .catch((err: unknown) => {
        this.logger.error(
          `Audit log failed for user deletion ${id}`,
          err instanceof Error ? err.stack : String(err),
        );
      });

    this.logger.log(`User deleted: ${user.email}`);
  }
}
