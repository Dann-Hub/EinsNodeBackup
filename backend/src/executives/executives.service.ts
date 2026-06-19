import { Injectable, NotFoundException } from '@nestjs/common';
import { Executive } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExecutiveDto } from './dto/create-executive.dto';
import { UpdateExecutiveDto } from './dto/update-executive.dto';

@Injectable()
export class ExecutivesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateExecutiveDto): Promise<Executive> {
    // If setting as current, you might need a transaction to deactivate previous holders
    return this.prisma.executive.create({
      data: dto,
      include: {
        member: true,
        position: true,
      },
    });
  }

  findAll(): Promise<Executive[]> {
    return this.prisma.executive.findMany({
      include: {
        member: true,
        position: true,
      },
      orderBy: {
        startDate: 'desc',
      },
    });
  }

  findCurrent(): Promise<Executive[]> {
    return this.prisma.executive.findMany({
      where: {
        isCurrent: true,
      },
      include: {
        member: true,
        position: true,
      },
    });
  }

  async findOne(id: string): Promise<Executive> {
    const executive = await this.prisma.executive.findUnique({
      where: { id },
      include: {
        member: true,
        position: true,
      },
    });

    if (!executive) {
      throw new NotFoundException(`Executive with ID ${id} not found`);
    }

    return executive;
  }

  async remove(id: string): Promise<Executive> {
    await this.findOne(id);
    return this.prisma.executive.delete({
      where: { id },
    });
  }

  async update(id: string, dto: UpdateExecutiveDto): Promise<Executive> {
    await this.findOne(id);
    return this.prisma.executive.update({
      where: { id },
      data: dto,
    });
  }
}
