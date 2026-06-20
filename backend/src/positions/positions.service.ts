import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { Position } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePositionDto } from './dto/create-position.dto';
import { UpdatePositionDto } from './dto/update-position.dto';

@Injectable()
export class PositionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreatePositionDto): Promise<Position> {
    // Check if a position with this exact title already exists
    const existing = await this.prisma.position.findUnique({
      where: { title: dto.title },
    });

    if (existing) {
      throw new ConflictException(
        `A position titled '${dto.title}' already exists.`,
      );
    }

    return this.prisma.position.create({
      data: dto,
    });
  }

  findAll(): Promise<Position[]> {
    return this.prisma.position.findMany({
      orderBy: {
        title: 'asc',
      },
    });
  }

  // --- REFACTORED: Search by Title ---
  async findOne(title: string): Promise<Position> {
    // 1. Decode just in case there are spaces (e.g., %20)
    const cleanTitle = decodeURIComponent(title).trim();

    // 2. Use findFirst instead of findUnique to unlock the 'insensitive' mode
    const position = await this.prisma.position.findFirst({
      where: {
        title: {
          equals: cleanTitle,
          mode: 'insensitive', // <-- This forces the database to ignore casing!
        },
      },
    });

    if (!position) {
      throw new NotFoundException(
        `Position with title '${cleanTitle}' not found`,
      );
    }

    return position;
  }

  async update(title: string, dto: UpdatePositionDto): Promise<Position> {
    // 1. Find the internal ID using the title
    const position = await this.findOne(title);

    // 2. Update using the secure UUID
    return this.prisma.position.update({
      where: { id: position.id },
      data: dto,
    });
  }

  async remove(title: string): Promise<Position> {
    // 1. Find the internal ID using the title
    const position = await this.findOne(title);

    return this.prisma.position.delete({
      where: { id: position.id },
    });
  }
}
