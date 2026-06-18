import { Controller, Get, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
// import { Roles } from '../auth/roles.decorator';
// import { RolesGuard } from '../auth/roles.guard';
// import { UserRole } from '@prisma/client';

@UseGuards(JwtAuthGuard)
// @Roles(UserRole.ADMIN, UserRole.ADMIN)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('statistics')
  getStatistics() {
    return this.dashboardService.getStatistics();
  }

  @Get('revenue-by-month')
  getRevenueByMonth() {
    return this.dashboardService.getRevenueByMonth();
  }

  @Get('member-growth')
  getMemberGrowth() {
    return this.dashboardService.getMemberGrowth();
  }

  @Get('payment-breakdown')
  getPaymentBreakdown() {
    return this.dashboardService.getPaymentBreakdown();
  }
}
