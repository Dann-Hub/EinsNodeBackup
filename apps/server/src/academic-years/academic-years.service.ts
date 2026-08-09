import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateAcademicYearDto } from './dto/create-academic-year.dto';
import { Cron } from '@nestjs/schedule';
import { MembersService } from '../members/members.service';

@Injectable()
export class AcademicYearsService {
  private readonly logger = new Logger(AcademicYearsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly membersService: MembersService,
  ) {}

  async create(dto: CreateAcademicYearDto) {
    const existing = await this.prisma.academicYear.findUnique({
      where: {
        name: dto.name,
      },
    });

    if (existing) {
      throw new BadRequestException('Academic year already exists');
    }

    const created = await this.prisma.academicYear.create({
      data: {
        name: dto.name,
      },
    });

    this.logger.log(`Academic year created: ${created.name}`);

    return created;
  }

  // promoteMembers is only set by the automated rollover: a manual activation
  // (admin switching years, possibly back to an older one) must never bump
  // every member's level as a side effect.
  async activate(id: string, options?: { promoteMembers?: boolean }) {
    return this.prisma.$transaction(
      async (tx) => {
        const year = await tx.academicYear.findUnique({
          where: { id },
        });

        if (!year) {
          throw new NotFoundException('Academic year not found');
        }

        if (year.isActive) {
          return year;
        }

        await tx.academicYear.updateMany({
          where: { isActive: true },
          data: { isActive: false },
        });

        const activated = await tx.academicYear.update({
          where: { id },
          data: { isActive: true },
        });

        // Passing `tx` ensures the promotion happens within the same
        // database transaction as the year switch.
        if (options?.promoteMembers) {
          await this.membersService.promoteAllMembers(tx);
        }

        this.logger.log(`Academic year activated: ${activated.name}`);

        return activated;
      },
      {
        // Bulk updating hundreds of students might take a moment, so we extend the transaction timeout
        timeout: 300000,
      },
    );
  }

  // ⚡ THE AUTOMATED CRON JOB ⚡
  // Runs at 00:00 (midnight) on September 1st, every year.
  // second | minute | hour | day of month | month | day of week
  @Cron('0 0 0 1 9 *', {
    timeZone: 'Africa/Accra',
  })
  async handleAutomatedAcademicYearRollover() {
    const currentYear = new Date().getFullYear(); // e.g., 2026
    const nextYear = currentYear + 1; // e.g., 2027
    const targetName = `${currentYear}/${nextYear}`; // "2026/2027"

    this.logger.log(
      `[Cron] Executing automated rollover to Academic Year: ${targetName}`,
    );

    // 1. Check if the year was already manually created by an admin beforehand
    let targetYear = await this.prisma.academicYear.findUnique({
      where: { name: targetName },
    });

    // 2. If it doesn't exist, create it on the fly
    if (!targetYear) {
      targetYear = await this.prisma.academicYear.create({
        data: { name: targetName },
      });
    }

    // 3. Activate it and promote members — the rollover is the only path
    // that promotes.
    await this.activate(targetYear.id, { promoteMembers: true });

    // 4. Alert all connected clients that the year has changed!

    this.logger.log(
      `[Cron] Successfully activated Academic Year: ${targetName}`,
    );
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
}
