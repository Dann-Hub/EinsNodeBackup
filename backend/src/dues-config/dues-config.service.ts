import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  ForbiddenException, // Added for blocking edits
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { UpdateDuesConfigDto } from './dto/update-dues-config.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AcademicYearsService } from '../academic-years/academic-years.service';
import { ActiveUserPayload } from '../common/types/active-user.type';

interface QueryWhere {
  itemName?: { contains: string; mode: 'insensitive' | 'default' };
  year?: string;
  isActive?: boolean;
}

@Injectable()
export class DuesConfigService {
  private readonly logger = new Logger(DuesConfigService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly academicYearsService: AcademicYearsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  /**
   * Helper: Ensures the operation is only allowed if the configuration
   * belongs to the currently active academic year.
   */
  private async validateIsCurrentYear(configYear: string) {
    const activeAcademicYear = await this.academicYearsService.getActive();

    if (!activeAcademicYear) {
      throw new NotFoundException('No active academic year found.');
    }

    if (configYear !== activeAcademicYear.name) {
      throw new ForbiddenException(
        `Modification denied. Dues configuration for ${configYear} is locked because it is not the current active academic year.`,
      );
    }

    return activeAcademicYear;
  }

  private async syncDatabaseActiveStatus(activeYearLabel: string) {
    // 1. Set all records that match the current year to isActive: true
    await this.prisma.billConfiguration.updateMany({
      where: {
        year: activeYearLabel,
        isActive: false, // Only update if it's currently wrong
      },
      data: { isActive: true },
    });

    // 2. Set all records that DO NOT match the current year to isActive: false
    await this.prisma.billConfiguration.updateMany({
      where: {
        year: { not: activeYearLabel },
        isActive: true, // Only update if it's currently wrong
      },
      data: { isActive: false },
    });
  }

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
    const activeAcademicYear = await this.academicYearsService.getActive();
    if (!activeAcademicYear) {
      throw new NotFoundException('No active academic year found.');
    }

    const yearLabel = activeAcademicYear.name;

    // Check if already exists
    const existing = await this.prisma.billConfiguration.findFirst({
      where: { year: yearLabel, itemName: dto.itemName.trim() },
    });

    if (existing) {
      throw new ConflictException(
        `${dto.itemName} already exists for ${yearLabel}`,
      );
    }

    // CREATE: Explicitly set isActive to true
    const config = await this.prisma.billConfiguration.create({
      data: {
        ...dto,
        year: yearLabel,
        itemName: dto.itemName.trim(),
        isActive: true,
      },
    });

    // Run sync to make sure any old years are set to false
    // (In case the academic year just changed)
    await this.syncDatabaseActiveStatus(yearLabel);

    // Audit Log...
    void this.auditLogs.createLog(
      'CREATE',
      'DUES_CONFIG',
      activeUser,
      config.id,
      `Created ${config.itemName}`,
    );

    this.logger.log(
      `Dues configuration created: ${config.itemName} for ${yearLabel}`,
    );

    return config;
  }

  async update(
    year: string,
    itemName: string,
    dto: UpdateDuesConfigDto,
    activeUser: ActiveUserPayload,
  ) {
    // 1. Find the specific record
    const config = await this.findSpecificItem(year, itemName);

    // 2. Requirement: Disable editing of previous years
    await this.validateIsCurrentYear(config.year);

    // 3. Update using the ID
    const updatedConfig = await this.prisma.billConfiguration.update({
      where: { id: config.id },
      data: {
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
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for dues config mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(
      `Dues configuration updated: ${updatedConfig.itemName} for ${updatedConfig.year}`,
    );

    return updatedConfig;
  }

  async remove(year: string, itemName: string, activeUser: ActiveUserPayload) {
    const config = await this.findSpecificItem(year, itemName);

    // Requirement: Disable deleting of previous years
    await this.validateIsCurrentYear(config.year);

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
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for dues config mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(
      `Dues configuration deleted: ${config.itemName} for ${config.year}`,
    );
  }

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

  async findAll(filters: {
    search?: string;
    year?: string;
    isActive?: boolean;
  }) {
    const activeYearRecord = await this.academicYearsService.getActive();
    const currentActiveYearLabel = activeYearRecord?.name;

    // Trigger sync in the background (don't 'await' if you want it to be faster,
    // or 'await' to ensure the DB is updated before the return)
    if (currentActiveYearLabel) {
      await this.syncDatabaseActiveStatus(currentActiveYearLabel);
    }

    const { search, year, isActive } = filters;
    const where: QueryWhere = {};

    if (search) {
      where.itemName = { contains: search, mode: 'insensitive' };
    }
    if (year) {
      where.year = year;
    }
    if (isActive !== undefined) {
      where.isActive = isActive;
    }

    return this.prisma.billConfiguration.findMany({
      where,
      orderBy: { year: 'desc' },
    });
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
