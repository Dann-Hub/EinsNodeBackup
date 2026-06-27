import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { UpdateDuesConfigDto } from './dto/update-dues-config.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AcademicYearsService } from '../academic-years/academic-years.service'; // <-- 1. Import Audit Logs

// 2. Define the payload for strict typing
export type ActiveUserPayload = {
  id: string;
  email: string;
  userName?: string;
  role?: string;
};

@Injectable()
export class DuesConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly academicYearsService: AcademicYearsService, // Inject AcademicYearsService
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findSpecificItem(year: string, itemName: string) {
    const cleanYear = decodeURIComponent(year).trim();
    const cleanName = decodeURIComponent(itemName).trim();

    const config = await this.prisma.billConfiguration.findFirst({
      where: {
        year: cleanYear,
        itemName: cleanName,
      },
    });

    if (!config) {
      throw new NotFoundException(
        `Config "${cleanName}" for year ${cleanYear} not found.`,
      );
    }
    return config;
  }

  async create(dto: CreateDuesConfigDto, activeUser: ActiveUserPayload) {
    // 1. Fetch the currently active academic year
    const activeAcademicYear = await this.academicYearsService.getActive();

    if (!activeAcademicYear) {
      throw new NotFoundException(
        'No active academic year found. Please activate an academic year first.',
      );
    }

    const yearLabel = activeAcademicYear.userName; // or .year, depending on your Prisma field

    // 2. Check if this specific item is already configured for THIS active year
    const existing = await this.prisma.billConfiguration.findFirst({
      where: {
        year: yearLabel,
        itemName: dto.itemName.trim(),
      },
    });

    if (existing) {
      throw new ConflictException(
        `${dto.itemName} is already configured for the academic year ${yearLabel}.`,
      );
    }

    // 3. Create the configuration
    const config = await this.prisma.billConfiguration.create({
      data: {
        ...dto,
        year: yearLabel, // Use the fetched year
        itemName: dto.itemName.trim(),
      },
    });

    // 4. Audit Log
    void this.auditLogs
      .createLog(
        'CREATE',
        'DUES_CONFIG',
        activeUser,
        config.id,
        `Created dues item "${config.itemName}" for ${config.year} at ${config.amount?.toString() ?? '0.00'}`,
      )
      .catch((err) => console.error('Audit Log failed:', err));

    return config;
  }

  // Update findByYear to return an array, since one year now has multiple items
  async findByYear(year: string) {
    const cleanYear = decodeURIComponent(year).trim();
    const configs = await this.prisma.billConfiguration.findMany({
      where: { year: cleanYear },
    });

    if (!configs || configs.length === 0) {
      throw new NotFoundException(
        `No dues configurations found for ${cleanYear}.`,
      );
    }

    return configs;
  }

  async update(
    year: string,
    itemName: string,
    dto: UpdateDuesConfigDto,
    activeUser: ActiveUserPayload,
  ) {
    // 1. Find the specific record
    const config = await this.findSpecificItem(year, itemName);

    // 2. Update using the ID we just found
    const updatedConfig = await this.prisma.billConfiguration.update({
      where: { id: config.id },
      data: {
        // Only update amount or itemName if provided
        amount: dto.amount,
        itemName: dto.itemName?.trim(),
      },
    });

    void this.auditLogs
      .createLog(
        'UPDATE',
        'DUES_CONFIG',
        activeUser,
        updatedConfig.id,
        `Updated ${updatedConfig.itemName} for ${updatedConfig.year}`,
      )
      .catch((err) => console.error('Audit Log failed:', err));

    return updatedConfig;
  }

  async findById(id: string) {
    const config = await this.prisma.billConfiguration.findUnique({
      where: { id },
    });

    if (!config) {
      throw new NotFoundException(
        `Dues configuration with ID ${id} not found.`,
      );
    }

    return config;
  }

  async findAll() {
    return this.prisma.billConfiguration.findMany({
      orderBy: { year: 'desc' },
    });
  }

  async remove(year: string, itemName: string, activeUser: ActiveUserPayload) {
    const config = await this.findSpecificItem(year, itemName);

    await this.prisma.billConfiguration.delete({
      where: { id: config.id },
    });

    void this.auditLogs
      .createLog(
        'DELETE',
        'DUES_CONFIG',
        activeUser,
        config.id,
        `Deleted ${config.itemName} for ${config.year}`,
      )
      .catch((err) => console.error('Audit Log failed:', err));
  }

  async getActive() {
    const activeConfig = await this.prisma.billConfiguration.findFirst({
      where: { isActive: true },
    });

    if (!activeConfig) {
      throw new NotFoundException(
        'No active dues configuration found. Please set a year as active.',
      );
    }

    return activeConfig;
  }
}
