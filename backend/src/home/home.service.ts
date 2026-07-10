import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { ActiveUserPayload } from '../common/types/active-user.type';

// SystemSetting keys backing the pieces of the public homepage that aren't
// their own database rows — chapter count and founding year are org facts
// an admin sets once, not something derived from member data.
const CHAPTER_COUNT_KEY = 'CHAPTER_COUNT';
const FOUNDING_YEAR_KEY = 'FOUNDING_YEAR';
const HERO_IMAGE_KEY = 'HERO_IMAGE_URL';

export interface HomeStats {
  memberCount: number;
  chapterCount: number | null;
  foundingYear: number | null;
}

@Injectable()
export class HomeService {
  private readonly logger = new Logger(HomeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
    private readonly storage: StorageService,
  ) {}

  async getStats(): Promise<HomeStats> {
    const [memberCount, chapterCountValue, foundingYearValue] =
      await Promise.all([
        this.prisma.member.count(),
        this.settingsService.getValue(CHAPTER_COUNT_KEY),
        this.settingsService.getValue(FOUNDING_YEAR_KEY),
      ]);

    return {
      memberCount,
      chapterCount: chapterCountValue ? Number(chapterCountValue) : null,
      foundingYear: foundingYearValue ? Number(foundingYearValue) : null,
    };
  }

  async getHeroImage(): Promise<{ url: string | null }> {
    const url = await this.settingsService.getValue(HERO_IMAGE_KEY);
    return { url };
  }

  async setHeroImage(
    file: Express.Multer.File,
    activeUser: ActiveUserPayload,
  ): Promise<{ url: string | null }> {
    const url = await this.storage.uploadFile(file, 'hero-images');
    await this.settingsService.update(
      { key: HERO_IMAGE_KEY, value: url },
      activeUser,
    );

    this.logger.log('Homepage hero image updated');

    return this.getHeroImage();
  }
}
