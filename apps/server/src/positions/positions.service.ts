import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { Position } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePositionDto } from './dto/create-position.dto';
import { UpdatePositionDto } from './dto/update-position.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service'; // <-- 1. Import Audit Logs
import { PermissionsService } from '../auth/permissions.service';
import { ActiveUserPayload } from '../common/types/active-user.type';

@Injectable()
export class PositionsService {
  private readonly logger = new Logger(PositionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService, // <-- 3. Inject Audit Logs
    private readonly permissions: PermissionsService,
  ) {}

  // 4. Added activeUser parameter
  async create(
    dto: CreatePositionDto,
    activeUser: ActiveUserPayload,
  ): Promise<Position> {
    const existing = await this.prisma.position.findUnique({
      where: { title: dto.title },
    });

    if (existing) {
      throw new ConflictException(
        `A position titled '${dto.title}' already exists.`,
      );
    }

    const position = await this.prisma.position.create({
      data: dto,
    });

    // 5. Fire Audit Log
    void this.auditLogs
      .createLog(
        'CREATE',
        'POSITION',
        activeUser,
        position.id,
        `Created position: ${position.title}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for position mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(`Position created: ${position.title}`);

    return position;
  }

  findAll(): Promise<Position[]> {
    return this.prisma.position.findMany({
      orderBy: {
        title: 'asc',
      },
    });
  }

  // Accepts either the id or the title. The admin UI holds ids (titles are
  // editable, so addressing a position by one is fragile mid-rename), while
  // existing links address positions by title — both have to resolve.
  async findOne(identifier: string): Promise<Position> {
    const clean = decodeURIComponent(identifier).trim();

    const position = await this.prisma.position.findFirst({
      where: {
        OR: [{ id: clean }, { title: { equals: clean, mode: 'insensitive' } }],
      },
    });

    if (!position) {
      throw new NotFoundException(`Position '${clean}' not found`);
    }

    return position;
  }

  // 4. Added activeUser parameter
  async update(
    title: string,
    dto: UpdatePositionDto,
    activeUser: ActiveUserPayload,
  ): Promise<Position> {
    const position = await this.findOne(title);

    const updatedPosition = await this.prisma.position.update({
      where: { id: position.id },
      data: dto,
    });

    // A permissions edit changes what every current holder of this position
    // may do — drop cached resolutions so it applies on their next request.
    if (dto.permissions) {
      this.permissions.invalidate();
    }

    // 5. Fire Audit Log
    void this.auditLogs
      .createLog(
        'UPDATE',
        'POSITION',
        activeUser,
        updatedPosition.id,
        `Updated position: ${updatedPosition.title}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for position mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(`Position updated: ${updatedPosition.title}`);

    return updatedPosition;
  }

  // 4. Added activeUser parameter
  async remove(
    title: string,
    activeUser: ActiveUserPayload,
  ): Promise<Position> {
    const position = await this.findOne(title);

    const deletedPosition = await this.prisma.position.delete({
      where: { id: position.id },
    });

    this.permissions.invalidate();

    // 5. Fire Audit Log
    void this.auditLogs
      .createLog(
        'DELETE',
        'POSITION',
        activeUser,
        deletedPosition.id,
        `Deleted position: ${deletedPosition.title}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed for position mutation',
          err instanceof Error ? err.stack : String(err),
        ),
      );

    this.logger.log(`Position deleted: ${deletedPosition.title}`);

    return deletedPosition;
  }
}
