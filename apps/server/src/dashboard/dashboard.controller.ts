import { Controller, Get } from '@nestjs/common';

import { DashboardService } from './dashboard.service';
import { Can } from '../auth/can.decorator';

// Revenue-heavy aggregates: gated on reports.view (admin/patron implicitly,
// executives via their position).
@Can('reports.view')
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
