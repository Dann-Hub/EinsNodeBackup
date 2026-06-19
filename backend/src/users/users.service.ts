import { Injectable, NotFoundException } from '@nestjs/common';
import { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UpdateUserDto } from './dto/update-user.dto';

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

  async update(id: string, dto: UpdateUserDto): Promise<User> {
    await this.findOne(id);

    // FIX 1: Explicitly annotate the variable type to satisfy no-unsafe-assignment
    const updatedUser: User = await this.prisma.user.update({
      where: { id },
      data: dto,
    });

    void this.auditLogs
      .createLog(
        'UPDATE',
        'USER',
        id,
        id,
        `Updated user profile: ${updatedUser.email}`,
      )
      // FIX 2: Type narrowing inside the catch block satisfies the linter
      .catch((err: unknown) => {
        if (err instanceof Error) {
          console.error('Audit Log failed:', err.message);
        } else {
          console.error('Audit Log failed:', String(err));
        }
      });

    return updatedUser;
  }

  async remove(id: string): Promise<void> {
    const user = await this.findOne(id);

    await this.prisma.user.delete({
      where: { id },
    });

    void this.auditLogs
      .createLog('DELETE', 'USER', id, id, `Deleted user: ${user.email}`)
      // FIX 2: Applied to remove() as well
      .catch((err: unknown) => {
        if (err instanceof Error) {
          console.error('Audit Log failed:', err.message);
        } else {
          console.error('Audit Log failed:', String(err));
        }
      });
  }
}
