import { Injectable, NotFoundException } from '@nestjs/common';
import { Event } from '@prisma/client'; // Import the model type
import { PrismaService } from '../prisma/prisma.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  // Explicitly return Promise<Event>
  create(dto: CreateEventDto): Promise<Event> {
    return this.prisma.event.create({
      data: {
        title: dto.title,
        description: dto.description,
        venue: dto.venue,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : null,
      },
    });
  }

  // Return Promise<Event[]>
  findAll(): Promise<Event[]> {
    return this.prisma.event.findMany({
      orderBy: { startDate: 'asc' },
    });
  }

  async findOne(id: string): Promise<Event> {
    const event = await this.prisma.event.findUnique({
      where: { id },
    });

    if (!event) {
      throw new NotFoundException(`Event with ID ${id} not found`);
    }

    return event;
  }

  async update(id: string, dto: UpdateEventDto): Promise<Event> {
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

  async remove(id: string): Promise<Event> {
    await this.findOne(id);
    return this.prisma.event.delete({ where: { id } });
  }

  getUpcoming(): Promise<Event[]> {
    return this.prisma.event.findMany({
      where: { startDate: { gte: new Date() } },
      orderBy: { startDate: 'asc' },
    });
  }

  getPast(): Promise<Event[]> {
    return this.prisma.event.findMany({
      where: { startDate: { lt: new Date() } },
      orderBy: { startDate: 'desc' },
    });
  }

  // Return a clearly defined interface instead of inferring 'any'
  async getStats(): Promise<{
    totalEvents: number;
    upcomingEvents: number;
    pastEvents: number;
    thisMonthEvents: number;
  }> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [totalEvents, upcomingEvents, pastEvents, thisMonthEvents] =
      await Promise.all([
        this.prisma.event.count(),
        this.prisma.event.count({ where: { startDate: { gte: now } } }),
        this.prisma.event.count({ where: { startDate: { lt: now } } }),
        this.prisma.event.count({
          where: { startDate: { gte: startOfMonth } },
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
