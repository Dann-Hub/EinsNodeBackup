import {
  Controller,
  Get,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { UserRole } from '@prisma/client';

import { ReportsService } from './reports.service';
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
  async getMembersReport(): Promise<any> {
    return this.reportsService.getMembersReport();
  }

  @Get('payments')
  @HttpCode(HttpStatus.OK)
  async getPaymentsReport(): Promise<any> {
    return this.reportsService.getPaymentsReport();
  }

  @Get('summary')
  @HttpCode(HttpStatus.OK)
  async getSummary(): Promise<any> {
    return this.reportsService.getSummary();
  }

  @Get('export/members')
  @HttpCode(HttpStatus.OK)
  async exportMembers(@Res() res: Response): Promise<void> {
    const buffer = await this.reportsService.exportMembers();

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename=members.xlsx');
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
