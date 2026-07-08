import {
  Controller,
  Get,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
  Query,
} from '@nestjs/common';
import type { Response } from 'express';
import { UserRole } from '@prisma/client';

import { ReportsService } from './reports.service';
import type {
  MemberWithGuardian,
  PaymentWithRelations,
  SummaryReport,
} from './reports.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('members')
  @HttpCode(HttpStatus.OK)
  async getMembersReport(): Promise<MemberWithGuardian[]> {
    return this.reportsService.getMembersReport();
  }

  @Get('payments')
  @HttpCode(HttpStatus.OK)
  async getPaymentsReport(): Promise<PaymentWithRelations[]> {
    return this.reportsService.getPaymentsReport();
  }

  @Get('summary')
  @HttpCode(HttpStatus.OK)
  async getSummary(): Promise<SummaryReport> {
    return this.reportsService.getSummary();
  }

  @HttpCode(HttpStatus.OK)
  @Get('members/export')
  async exportMembers(
    @Query('type') type: 'CATEGORY' | 'DEPARTMENT' | 'LEVEL' | 'PROGRAMME',
    @Query('value') value: string,
    @Query('filename') filename: string,
    @Res() res: Response,
  ) {
    const buffer = await this.reportsService.exportMembersByFilter(type, value);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    const finalFilename = filename
      ? `${filename.replace(/[^a-z0-9]/gi, '_')}.xlsx`
      : 'report.xlsx';

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${finalFilename}"`,
    );
    res.send(buffer);
  }

  @Get('export/payments')
  @HttpCode(HttpStatus.OK)
  async exportPayments(@Res() res: Response): Promise<void> {
    const buffer = await this.reportsService.exportPayments();

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename=payments.xlsx');
    res.send(buffer);
  }
}
