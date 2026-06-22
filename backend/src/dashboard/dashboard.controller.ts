import { Controller, Get, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';

import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  // Restricting the entire dashboard to ADMINs only.
  // If you want to allow standard members to see limited stats,
  // you can move the @Roles decorator to individual methods.
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @Get('statistics')
  getStatistics() {
    return this.dashboardService.getStatistics();
  }

  @Roles(UserRole.ADMIN)
  @Get('revenue-by-month')
  getRevenueByMonth() {
    return this.dashboardService.getRevenueByMonth();
  }

  @Roles(UserRole.ADMIN)
  @Get('member-growth')
  getMemberGrowth() {
    return this.dashboardService.getMemberGrowth();
  }

  @Roles(UserRole.ADMIN)
  @Get('payment-breakdown')
  getPaymentBreakdown() {
    return this.dashboardService.getPaymentBreakdown();
  }
}
