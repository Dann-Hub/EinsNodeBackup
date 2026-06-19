import { Injectable, NotFoundException } from '@nestjs/common';
import { SystemSetting } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UpdateSettingDto } from './dto/update-setting.dto';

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

  async update(dto: UpdateSettingDto): Promise<SystemSetting> {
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

    // Audit the configuration change
    void this.auditLogs
      .createLog(
        'UPDATE',
        'SETTING',
        dto.key,
        undefined,
        `Updated setting ${dto.key} to ${dto.value}`,
      )
      .catch((err) => console.error('Audit Log failed:', err));

    return updatedSetting;
  }
}
