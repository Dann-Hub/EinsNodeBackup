import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateSettingDto } from './dto/update-setting.dto';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAll() {
    return this.prisma.systemSetting.findMany({
      orderBy: {
        key: 'asc',
      },
    });
  }

  async getByKey(key: string) {
    return this.prisma.systemSetting.findUnique({
      where: {
        key,
      },
    });
  }

  async getValue(key: string) {
    const setting = await this.prisma.systemSetting.findUnique({
      where: {
        key,
      },
    });

    return setting?.value ?? null;
  }

  async update(dto: UpdateSettingDto) {
    return this.prisma.systemSetting.upsert({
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
  }
}
