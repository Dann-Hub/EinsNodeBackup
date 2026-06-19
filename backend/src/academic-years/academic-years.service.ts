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
    // Wrap the deactivation and activation in a transaction to prevent a state
    // where NO academic year is active if the server crashes mid-request.
    return this.prisma.$transaction(async (tx) => {
      const year = await tx.academicYear.findUnique({
        where: { id },
      });

      if (!year) {
        throw new NotFoundException('Academic year not found');
      }

      // Optimization: If it's already active, no need to touch the database again
      if (year.isActive) {
        return year;
      }

      // Only deactivate years that are currently active (usually just 1)
      await tx.academicYear.updateMany({
        where: {
          isActive: true,
        },
        data: {
          isActive: false,
        },
      });

      // Activate the target year
      return tx.academicYear.update({
        where: { id },
        data: { isActive: true },
      });
    });
  }
}
