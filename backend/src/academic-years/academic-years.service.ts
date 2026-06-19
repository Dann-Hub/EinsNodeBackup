import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateAcademicYearDto } from './dto/create-academic-year.dto';

@Injectable()
export class AcademicYearsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateAcademicYearDto) {
    const existing = await this.prisma.academicYear.findUnique({
      where: {
        name: dto.name,
      },
    });

    if (existing) {
      throw new BadRequestException('Academic year already exists');
    }

    return this.prisma.academicYear.create({
      data: {
        name: dto.name,
      },
    });
  }

  async findAll() {
    return this.prisma.academicYear.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async getActive() {
    const year = await this.prisma.academicYear.findFirst({
      where: {
        isActive: true,
      },
    });

    if (!year) {
      throw new NotFoundException('No active academic year found');
    }

    return year;
  }

  async activate(id: string) {
    const year = await this.prisma.academicYear.findUnique({
      where: {
        id,
      },
    });

    if (!year) {
      throw new NotFoundException('Academic year not found');
    }

    await this.prisma.academicYear.updateMany({
      data: {
        isActive: false,
      },
    });

    return this.prisma.academicYear.update({
      where: {
        id,
      },
      data: {
        isActive: true,
      },
    });
  }
}
