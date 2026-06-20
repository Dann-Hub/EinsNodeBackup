import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service'; // <-- Import Settings
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { UpdateDuesConfigDto } from './dto/update-dues-config.dto';

@Injectable()
export class DuesConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService, // <-- Inject it here
  ) {}

  async create(dto: CreateDuesConfigDto) {
    // 1. Clean the incoming string
    const cleanYear = dto.year.trim();

    // 2. Prevent duplicate configs for the same year
    const existing = await this.prisma.duesConfiguration.findUnique({
      where: { year: cleanYear },
    });

    if (existing) {
      throw new ConflictException(
        `Dues configuration for year ${cleanYear} already exists.`,
      );
    }

    // 3. Create the configuration
    return this.prisma.duesConfiguration.create({
      data: {
        ...dto, // <-- This automatically includes newMemberDues, tshirtFee, etc!
        year: cleanYear, // <-- This overrides the raw DTO year with our safely trimmed version
      },
    });
  }

  async update(year: string, dto: UpdateDuesConfigDto) {
    // 1. Verify it exists using our new smart lookup
    const config = await this.findByYear(year);

    // 2. Update using the internal ID we just resolved
    return this.prisma.duesConfiguration.update({
      where: { id: config.id },
      data: {
        ...dto, // <-- Safely passes any updated fees from the frontend
        year: dto.year ? dto.year.trim() : undefined,
      },
    });
  }

  async findAll() {
    return this.prisma.duesConfiguration.findMany({
      orderBy: { year: 'desc' }, // Keeps the newest years at the top
    });
  }

  // --- REFACTORED: Look up strictly by the year string ---
  async findByYear(year: string) {
    // Decode in case the frontend sends a URL-encoded slash (e.g., 2025%2F2026)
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

  async remove(year: string) {
    const config = await this.findByYear(year);

    await this.prisma.duesConfiguration.delete({
      where: { id: config.id },
    });

    return {
      message: `Configuration for ${config.year} deleted successfully.`,
    };
  }

  // --- REFACTORED: Much simpler, uses your actual database column ---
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

  // --- ADDED: Safely toggle the active year ---
  async setActiveYear(year: string) {
    const config = await this.findByYear(year); // Ensures the year actually exists

    return this.prisma.$transaction(async (tx) => {
      // 1. Turn EVERYTHING off first
      await tx.duesConfiguration.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });

      // 2. Turn the requested year ON
      return tx.duesConfiguration.update({
        where: { id: config.id },
        data: { isActive: true },
      });
    });
  }
}
