import { Injectable, NotFoundException } from '@nestjs/common';
import { User } from '@prisma/client';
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

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findAll(page: number, limit: number): Promise<User[]> {
    return this.prisma.user.findMany({
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({
      where: { id },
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
  ): Promise<User> {
    const beforeState = await this.findOne(id);

    const updatedUser: User = await this.prisma.user.update({
      where: { id },
      data: dto,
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
        if (err instanceof Error) {
          console.error('Audit Log failed:', err.message);
        } else {
          console.error('Audit Log failed:', String(err));
        }
      });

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
        if (err instanceof Error) {
          console.error('Audit Log failed:', err.message);
        } else {
          console.error('Audit Log failed:', String(err));
        }
      });
  }
}
