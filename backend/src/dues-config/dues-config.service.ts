import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';

@Injectable()
export class DuesConfigService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateDuesConfigDto) {
    const academicYear = await this.prisma.academicYear.findUnique({
      where: {
        id: dto.academicYearId,
      },
    });

    if (!academicYear) {
      throw new NotFoundException('Academic year not found');
    }

    const existingConfig = await this.prisma.duesConfiguration.findFirst({
      where: {
        academicYearId: dto.academicYearId,
      },
    });

    if (existingConfig) {
      throw new BadRequestException(
        'Dues configuration already exists for this academic year',
      );
    }

    await this.prisma.duesConfiguration.updateMany({
      where: {
        isActive: true,
      },
      data: {
        isActive: false,
      },
    });

    const config = await this.prisma.duesConfiguration.create({
      data: {
        academicYearId: dto.academicYearId,
        newMemberDues: dto.newMemberDues,
        continuingMemberDues: dto.continuingMemberDues,
        membershipCardFee: dto.membershipCardFee,
        tshirtFee: dto.tshirtFee,
        isActive: true,
      },
      include: {
        academicYear: true,
      },
    });

    return config;
  }

  async getActiveConfig() {
    const config = await this.prisma.duesConfiguration.findFirst({
      where: {
        isActive: true,
      },
      include: {
        academicYear: true,
      },
    });

    if (!config) {
      throw new NotFoundException('No active dues configuration found');
    }

    return config;
  }

  async findAll() {
    return this.prisma.duesConfiguration.findMany({
      include: {
        academicYear: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string) {
    const config = await this.prisma.duesConfiguration.findUnique({
      where: {
        id,
      },
      include: {
        academicYear: true,
      },
    });

    if (!config) {
      throw new NotFoundException('Dues configuration not found');
    }

    return config;
  }

  async activate(id: string) {
    const config = await this.findOne(id);

    await this.prisma.duesConfiguration.updateMany({
      where: {
        isActive: true,
      },
      data: {
        isActive: false,
      },
    });

    return this.prisma.duesConfiguration.update({
      where: {
        id: config.id,
      },
      data: {
        isActive: true,
      },
      include: {
        academicYear: true,
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    await this.prisma.duesConfiguration.delete({
      where: {
        id,
      },
    });

    return {
      message: 'Dues configuration deleted successfully',
    };
  }
}
