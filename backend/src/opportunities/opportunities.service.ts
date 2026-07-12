import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';

import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

import { CreateOpportunityDto } from './dto/create-opportunity.dto';
import { UpdateOpportunityDto } from './dto/update-opportunity.dto';

@Injectable()
export class OpportunitiesService {
  private readonly logger = new Logger(OpportunitiesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private logAudit(
    action: string,
    actor: AuthUser | undefined,
    entityId: string,
    description: string,
    snapshots?: { before?: unknown; after?: unknown },
    req?: Request,
  ) {
    void this.auditLogs
      .createLog(
        action,
        'OPPORTUNITY',
        actor,
        entityId,
        description,
        snapshots,
        req,
      )
      .catch((err: unknown) =>
        this.logger.error('Audit Log failed', String(err)),
      );
  }

  private toData(dto: CreateOpportunityDto | UpdateOpportunityDto) {
    const { deadline, ...rest } = dto;
    return {
      ...rest,
      ...(deadline !== undefined
        ? { deadline: deadline ? new Date(deadline) : null }
        : {}),
    };
  }

  async create(dto: CreateOpportunityDto, actor?: AuthUser, req?: Request) {
    const opportunity = await this.prisma.opportunity.create({
      data: this.toData(dto) as CreateOpportunityDto & { deadline?: Date },
    });

    this.logger.log(`Opportunity created: ${opportunity.id}`);
    this.logAudit(
      'CREATE',
      actor,
      opportunity.id,
      `Created opportunity "${opportunity.title}"`,
      { after: opportunity },
      req,
    );

    return opportunity;
  }

  findAll() {
    return this.prisma.opportunity.findMany({
      orderBy: [{ deadline: { sort: 'asc', nulls: 'last' } }],
    });
  }

  // PUBLIC: the homepage/opportunities page — published only, nearest deadline first
  getPublished() {
    return this.prisma.opportunity.findMany({
      where: { published: true },
      orderBy: [{ deadline: { sort: 'asc', nulls: 'last' } }],
    });
  }

  async findOne(id: string) {
    const opportunity = await this.prisma.opportunity.findUnique({
      where: { id },
    });
    if (!opportunity) {
      throw new NotFoundException(`Opportunity ${id} not found`);
    }
    return opportunity;
  }

  async update(
    id: string,
    dto: UpdateOpportunityDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const before = await this.findOne(id);
    const updated = await this.prisma.opportunity.update({
      where: { id },
      data: this.toData(dto),
    });

    this.logAudit(
      'UPDATE',
      actor,
      id,
      `Updated opportunity "${updated.title}"`,
      { before, after: updated },
      req,
    );

    return updated;
  }

  async remove(id: string, actor?: AuthUser, req?: Request) {
    const before = await this.findOne(id);
    await this.prisma.opportunity.delete({ where: { id } });

    this.logAudit(
      'DELETE',
      actor,
      id,
      `Deleted opportunity "${before.title}"`,
      { before },
      req,
    );
  }
}
