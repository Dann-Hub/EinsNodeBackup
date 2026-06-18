import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateEventDto) {
    return this.prisma.event.create({
      data: {
        title: dto.title,
        description: dto.description,
        venue: dto.venue,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      },
    });
  }

  findAll() {
    return this.prisma.event.findMany({
      orderBy: {
        startDate: 'asc',
      },
    });
  }

  async findOne(id: string) {
    const event = await this.prisma.event.findUnique({
      where: { id },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return event;
  }

  async update(id: string, dto: UpdateEventDto) {
    await this.findOne(id);

    return this.prisma.event.update({
      where: { id },

      data: {
        ...dto,

        startDate: dto.startDate ? new Date(dto.startDate) : undefined,

        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    return this.prisma.event.delete({
      where: { id },
    });
  }

  getUpcoming() {
    return this.prisma.event.findMany({
      where: {
        startDate: {
          gte: new Date(),
        },
      },

      orderBy: {
        startDate: 'asc',
      },
    });
  }

  getPast() {
    return this.prisma.event.findMany({
      where: {
        startDate: {
          lt: new Date(),
        },
      },

      orderBy: {
        startDate: 'desc',
      },
    });
  }

  async getStats() {
    const now = new Date();

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [totalEvents, upcomingEvents, pastEvents, thisMonthEvents] =
      await Promise.all([
        this.prisma.event.count(),

        this.prisma.event.count({
          where: {
            startDate: {
              gte: now,
            },
          },
        }),

        this.prisma.event.count({
          where: {
            startDate: {
              lt: now,
            },
          },
        }),

        this.prisma.event.count({
          where: {
            startDate: {
              gte: startOfMonth,
            },
          },
        }),
      ]);

    return {
      totalEvents,
      upcomingEvents,
      pastEvents,
      thisMonthEvents,
    };
  }
}
