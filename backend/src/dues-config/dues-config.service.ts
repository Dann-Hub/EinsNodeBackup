import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { UpdateDuesConfigDto } from './dto/update-dues-config.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service'; // <-- 1. Import Audit Logs

// 2. Define the payload for strict typing
export type ActiveUserPayload = {
  id: string;
  email: string;
  name?: string;
  role?: string;
};

@Injectable()
export class DuesConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
    private readonly auditLogs: AuditLogsService, // <-- 3. Inject Audit Logs
  ) {}

  async create(dto: CreateDuesConfigDto, activeUser: ActiveUserPayload) {
    const cleanYear = dto.year.trim();

    const existing = await this.prisma.duesConfiguration.findUnique({
      where: { year: cleanYear },
    });

    if (existing) {
      throw new ConflictException(
        `Dues configuration for year ${cleanYear} already exists.`,
      );
    }

    const config = await this.prisma.duesConfiguration.create({
      data: {
        ...dto,
        year: cleanYear,
      },
    });

    // 4. Fire Audit Log
    void this.auditLogs
      .createLog(
        'CREATE',
        'DUES_CONFIG',
        activeUser,
        config.id,
        `Created dues configuration for ${config.year}`,
      )
      .catch((err) => console.error('Audit Log failed:', err));

    return config;
  }

  async update(
    year: string,
    dto: UpdateDuesConfigDto,
    activeUser: ActiveUserPayload,
  ) {
    const config = await this.findByYear(year);

    const updatedConfig = await this.prisma.duesConfiguration.update({
      where: { id: config.id },
      data: {
        ...dto,
        year: dto.year ? dto.year.trim() : undefined,
      },
    });

    // 4. Fire Audit Log
    void this.auditLogs
      .createLog(
        'UPDATE',
        'DUES_CONFIG',
        activeUser,
        updatedConfig.id,
        `Updated dues configuration for ${updatedConfig.year}`,
      )
      .catch((err) => console.error('Audit Log failed:', err));

    return updatedConfig;
  }

  async findAll() {
    return this.prisma.duesConfiguration.findMany({
      orderBy: { year: 'desc' },
    });
  }

  async findByYear(year: string) {
    const cleanYear = decodeURIComponent(year).trim();

    const config = await this.prisma.duesConfiguration.findUnique({
      where: { year: cleanYear },
    });

    if (!config) {
      throw new NotFoundException(
        `Dues configuration for ${cleanYear} not found.`,
      );
    }

    return config;
  }

  async remove(year: string, activeUser: ActiveUserPayload) {
    const config = await this.findByYear(year);

    await this.prisma.duesConfiguration.delete({
      where: { id: config.id },
    });

    // 4. Fire Audit Log
    void this.auditLogs
      .createLog(
        'DELETE',
        'DUES_CONFIG',
        activeUser,
        config.id,
        `Deleted dues configuration for ${config.year}`,
      )
      .catch((err) => console.error('Audit Log failed:', err));

    return {
      message: `Configuration for ${config.year} deleted successfully.`,
    };
  }

  async getActive() {
    const activeConfig = await this.prisma.duesConfiguration.findFirst({
      where: { isActive: true },
    });

    if (!activeConfig) {
      throw new NotFoundException(
        'No active dues configuration found. Please set a year as active.',
      );
    }

    return activeConfig;
  }

  async setActiveYear(year: string, activeUser: ActiveUserPayload) {
    const config = await this.findByYear(year);

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.duesConfiguration.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });

      return tx.duesConfiguration.update({
        where: { id: config.id },
        data: { isActive: true },
      });
    });

    // 4. Fire Audit Log
    void this.auditLogs
      .createLog(
        'UPDATE',
        'DUES_CONFIG',
        activeUser,
        config.id,
        `Set ${config.year} as the active dues configuration`,
      )
      .catch((err) => console.error('Audit Log failed:', err));

    return result;
  }
}
