import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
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
// JSON string[] of hero carousel photos; the legacy single HERO_IMAGE_URL is
// folded in as the first slide until it's replaced.
const HERO_IMAGES_KEY = 'HERO_IMAGE_URLS';
const MAX_HERO_IMAGES = 8;
// Full-viewport carousel backgrounds: stored as a single ~2000px AVIF
// rendition (StorageService.uploadOptimizedImage) — nothing ever needs the
// multi-MB original back.
const HERO_IMAGE_WIDTH = 2000;
const HERO_IMAGE_QUALITY = 60;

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
    const url = await this.storage.uploadOptimizedImage(
      file.buffer,
      file.mimetype,
      file.originalname,
      'hero-images',
      HERO_IMAGE_WIDTH,
      HERO_IMAGE_QUALITY,
    );
    await this.settingsService.update(
      { key: HERO_IMAGE_KEY, value: url },
      activeUser,
    );

    this.logger.log('Homepage hero image updated');

    return this.getHeroImage();
  }

  private async readHeroImageList(): Promise<string[]> {
    const raw = await this.settingsService.getValue(HERO_IMAGES_KEY);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((u): u is string => typeof u === 'string')
        : [];
    } catch {
      return [];
    }
  }

  async getHeroImages(): Promise<{ urls: string[] }> {
    const [list, legacy] = await Promise.all([
      this.readHeroImageList(),
      this.settingsService.getValue(HERO_IMAGE_KEY),
    ]);

    const urls =
      legacy && !list.includes(legacy) ? [legacy, ...list] : [...list];

    return { urls };
  }

  async addHeroImage(
    file: Express.Multer.File,
    activeUser: ActiveUserPayload,
  ): Promise<{ urls: string[] }> {
    const { urls } = await this.getHeroImages();
    if (urls.length >= MAX_HERO_IMAGES) {
      throw new BadRequestException(
        `At most ${MAX_HERO_IMAGES} hero images are supported — remove one first`,
      );
    }

    const url = await this.storage.uploadOptimizedImage(
      file.buffer,
      file.mimetype,
      file.originalname,
      'hero-images',
      HERO_IMAGE_WIDTH,
      HERO_IMAGE_QUALITY,
    );
    await this.settingsService.update(
      { key: HERO_IMAGES_KEY, value: JSON.stringify([...urls, url]) },
      activeUser,
    );

    this.logger.log('Homepage hero image added');

    return this.getHeroImages();
  }

  async removeHeroImage(
    url: string,
    activeUser: ActiveUserPayload,
  ): Promise<{ urls: string[] }> {
    const { urls } = await this.getHeroImages();
    if (!urls.includes(url)) {
      throw new NotFoundException('Hero image not found');
    }

    const remaining = urls.filter((u) => u !== url);
    await this.settingsService.update(
      { key: HERO_IMAGES_KEY, value: JSON.stringify(remaining) },
      activeUser,
    );
    // If the removed image was the legacy single hero, clear that key too so
    // it doesn't resurface as the first slide.
    const legacy = await this.settingsService.getValue(HERO_IMAGE_KEY);
    if (legacy === url) {
      await this.settingsService.update(
        { key: HERO_IMAGE_KEY, value: '' },
        activeUser,
      );
    }

    this.logger.log('Homepage hero image removed');

    return this.getHeroImages();
  }
}
