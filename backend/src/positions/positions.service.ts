import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreatePositionDto } from './dto/create-position.dto';
import { UpdatePositionDto } from './dto/update-position.dto';

@Injectable()
export class PositionsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreatePositionDto) {
    return this.prisma.position.create({
      data: dto,
    });
  }

  findAll() {
    return this.prisma.position.findMany({
      orderBy: {
        title: 'asc',
      },
    });
  }

  async findOne(id: string) {
    const position = await this.prisma.position.findUnique({
      where: { id },
    });

    if (!position) {
      throw new NotFoundException('Position not found');
    }

    return position;
  }

  async update(id: string, dto: UpdatePositionDto) {
    await this.findOne(id);

    return this.prisma.position.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    return this.prisma.position.delete({
      where: { id },
    });
  }
}
