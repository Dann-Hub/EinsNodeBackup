import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { SystemSetting } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UpdateSettingDto } from './dto/update-setting.dto';
import { ActiveUserPayload } from '../common/types/active-user.type';
import {
  BRANDING_KEYS,
  brandingDefaults,
  isBrandingKey,
  validateBrandingValue,
} from './branding';

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getAll(): Promise<SystemSetting[]> {
    return this.prisma.systemSetting.findMany({
      // `secret.`-prefixed rows hold server-side credentials (e.g. the
      // Google OAuth refresh token) — they must never reach the admin UI.
      where: { NOT: { key: { startsWith: 'secret.' } } },
      orderBy: {
        key: 'asc',
      },
    });
  }

  async get(key: string): Promise<SystemSetting> {
    const setting = key.startsWith('secret.')
      ? null
      : await this.prisma.systemSetting.findUnique({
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

  /**
   * Resolved branding: catalog defaults overlaid with whatever this
   * association has configured. Always complete — a missing or blanked row
   * falls back to its default rather than rendering an empty logo or name.
   *
   * Public: the marketing site, login page and receipt verification all render
   * before anyone authenticates.
   */
  async getBranding(): Promise<Record<string, string>> {
    const rows = await this.prisma.systemSetting.findMany({
      where: { key: { in: BRANDING_KEYS } },
    });

    const branding = brandingDefaults();
    for (const row of rows) {
      // An empty stored value means "unset" — fall through to the default.
      if (row.value?.trim()) branding[row.key] = row.value;
    }
    return branding;
  }

  /**
   * Bulk branding update. Everything is validated before anything is written,
   * so a single bad colour cannot leave the association half-rebranded.
   */
  async updateBranding(
    values: Record<string, string>,
    activeUser: ActiveUserPayload,
  ): Promise<Record<string, string>> {
    const entries = Object.entries(values);

    const unknown = entries
      .map(([key]) => key)
      .filter((key) => !isBrandingKey(key));
    if (unknown.length) {
      throw new BadRequestException(
        `Unknown branding ${unknown.length === 1 ? 'key' : 'keys'}: ${unknown.join(', ')}`,
      );
    }

    const clean: [string, string][] = [];
    for (const [key, value] of entries) {
      try {
        clean.push([key, validateBrandingValue(key, String(value ?? ''))]);
      } catch (err) {
        throw new BadRequestException(
          err instanceof Error ? err.message : `Invalid value for ${key}`,
        );
      }
    }

    await this.prisma.$transaction(
      clean.map(([key, value]) =>
        this.prisma.systemSetting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        }),
      ),
    );

    void this.auditLogs
      .createLog(
        'UPDATE',
        'BRANDING',
        activeUser,
        'branding',
        `Updated branding: ${clean.map(([k]) => k).join(', ')}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for branding update',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(`Branding updated: ${clean.length} field(s)`);

    return this.getBranding();
  }

  // 2. Added activeUser parameter
  async update(
    dto: UpdateSettingDto,
    activeUser: ActiveUserPayload,
  ): Promise<SystemSetting> {
    if (dto.key.startsWith('secret.')) {
      throw new NotFoundException(`Setting with key "${dto.key}" not found`);
    }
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
        this.logger.error(
          `Audit log failed for setting update ${dto.key}`,
          err instanceof Error ? err.stack : String(err),
        );
      });

    this.logger.log(`System setting updated: ${dto.key}`);

    return updatedSetting;
  }
}
