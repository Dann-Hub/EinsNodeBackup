import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { ReportsService } from './reports.service';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '@prisma/client';

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('members')
  getMembersReport() {
    return this.reportsService.getMembersReport();
  }

  @Get('payments')
  getPaymentsReport() {
    return this.reportsService.getPaymentsReport();
  }

  @Get('summary')
  getSummary() {
    return this.reportsService.getSummary();
  }

  @Get('export/members')
  async exportMembers(@Res() res: Response) {
    const buffer = await this.reportsService.exportMembers();

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );

    res.setHeader('Content-Disposition', 'attachment; filename=members.xlsx');
    res.send(buffer);
  }

  @Get('export/payments')
  async exportPayments(@Res() res: Response) {
    const buffer = await this.reportsService.exportPayments();

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );

    res.setHeader('Content-Disposition', 'attachment; filename=payments.xlsx');

    res.send(buffer);
  }
}
