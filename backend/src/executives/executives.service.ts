import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
// import { Executive } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExecutiveDto } from './dto/create-executive.dto';
import { UpdateExecutiveDto } from './dto/update-executive.dto';

@Injectable()
export class ExecutivesService {
  private readonly logger = new Logger(ExecutivesService.name);

  constructor(private readonly prisma: PrismaService) {}

  // --- SMART HELPER: Resolves an executive via their student ID ---
  private async getExecutiveByIdentifier(identifier: string) {
    const executive = await this.prisma.executive.findFirst({
      where: {
        member: {
          OR: [{ indexNumber: identifier }, { referenceNumber: identifier }],
        },
      },
      include: {
        member: true, // Return member details alongside executive details
      },
    });

    if (!executive) {
      throw new NotFoundException(
        `No executive record found for student with identifier: ${identifier}`,
      );
    }

    return executive;
  }

  async create(dto: CreateExecutiveDto) {
    // 1. Resolve the member
    const member = await this.prisma.member.findFirst({
      where: {
        OR: [
          { indexNumber: dto.memberIdentifier },
          { referenceNumber: dto.memberIdentifier },
        ],
      },
    });

    if (!member) {
      throw new NotFoundException(
        `Member with identifier ${dto.memberIdentifier} not found.`,
      );
    }

    // 2. Prevent duplicate active roles (Optional: depending on your logic)
    const existing = await this.prisma.executive.findFirst({
      where: { memberId: member.id },
    });

    if (existing) {
      throw new ConflictException(
        `This member is already registered as an executive.`,
      );
    }

    // 3. Extract the identifier out of the DTO so Prisma doesn't trip on it
    const executiveData = { ...dto };
    Reflect.deleteProperty(executiveData, 'memberIdentifier');

    const executive = await this.prisma.executive.create({
      data: {
        ...executiveData,
        memberId: member.id,
      },
      include: { member: true },
    });

    this.logger.log(
      `Executive role created for member ${member.indexNumber || member.referenceNumber}`,
    );

    return executive;
  }

  findAll(current?: boolean) {
    return this.prisma.executive.findMany({
      where: current ? { isCurrent: true } : undefined,
      include: { member: true, position: true },
      orderBy: { startDate: 'asc' },
    });
  }

  // --- REFACTORED: Use the smart lookup ---
  async findOne(identifier: string) {
    return this.getExecutiveByIdentifier(identifier);
  }

  async update(identifier: string, dto: UpdateExecutiveDto) {
    // 1. Find the actual internal database ID
    const executive = await this.getExecutiveByIdentifier(identifier);

    // 2. Clone the DTO and use Reflect to safely remove the identifier
    const updateData = { ...dto };
    Reflect.deleteProperty(updateData, 'memberIdentifier');

    // 3. Update using the secure UUID
    const updated = await this.prisma.executive.update({
      where: { id: executive.id },
      data: updateData,
      include: { member: true },
    });

    this.logger.log(`Executive role updated: ${identifier}`);

    return updated;
  }

  async remove(identifier: string) {
    const executive = await this.getExecutiveByIdentifier(identifier);

    await this.prisma.executive.delete({
      where: { id: executive.id },
    });

    this.logger.log(`Executive role removed: ${identifier}`);

    return { message: `Executive role removed successfully.` };
  }
}
