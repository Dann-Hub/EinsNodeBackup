import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';

@Injectable()
export class AnnouncementsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateAnnouncementDto) {
    return this.prisma.announcement.create({
      data: dto,
    });
  }

  async findAll() {
    return this.prisma.announcement.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string) {
    const announcement = await this.prisma.announcement.findUnique({
      where: { id },
    });

    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }

    return announcement;
  }

  async update(id: string, dto: UpdateAnnouncementDto) {
    // Check if it exists first to ensure a clean 404 is thrown if not found
    await this.findOne(id);

    return this.prisma.announcement.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string) {
    // Check if it exists first to ensure a clean 404 is thrown if not found
    await this.findOne(id);

    return this.prisma.announcement.delete({
      where: { id },
    });
  }

  async getPublished() {
    return this.prisma.announcement.findMany({
      where: {
        published: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
