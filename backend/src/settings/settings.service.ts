import { Injectable, NotFoundException } from '@nestjs/common';
import { SystemSetting } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UpdateSettingDto } from './dto/update-setting.dto';

// 1. Define the payload for strict typing
export type ActiveUserPayload = {
  id: string;
  email: string;
  name?: string;
  role?: string;
};

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getAll(): Promise<SystemSetting[]> {
    return this.prisma.systemSetting.findMany({
      orderBy: {
        key: 'asc',
      },
    });
  }

  async get(key: string): Promise<SystemSetting> {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key },
    });

    if (!setting) {
      throw new NotFoundException(`Setting with key "${key}" not found`);
    }

    return setting;
  }

  async getValue(key: string): Promise<string | null> {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key },
    });

    return setting?.value ?? null;
  }

  // 2. Added activeUser parameter
  async update(
    dto: UpdateSettingDto,
    activeUser: ActiveUserPayload,
  ): Promise<SystemSetting> {
    const updatedSetting = await this.prisma.systemSetting.upsert({
      where: {
        key: dto.key,
      },
      update: {
        value: dto.value,
      },
      create: {
        key: dto.key,
        value: dto.value,
      },
    });

    // 3. Fire the Audit Log with the actual user!
    void this.auditLogs
      .createLog(
        'UPDATE',
        'SETTING',
        activeUser, // <-- FIX: Replaced undefined with the active user
        dto.key,
        `Updated system setting: ${dto.key}`,
      )
      .catch((err: unknown) => {
        if (err instanceof Error) {
          console.error('Audit Log failed:', err.message);
        } else {
          console.error('Audit Log failed:', String(err));
        }
      });

    return updatedSetting;
  }
}
