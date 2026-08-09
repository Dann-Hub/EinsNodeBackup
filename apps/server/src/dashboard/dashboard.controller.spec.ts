import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

describe('DashboardController', () => {
  let controller: DashboardController;
  let service: {
    getStatistics: jest.Mock;
    getRevenueByMonth: jest.Mock;
    getMemberGrowth: jest.Mock;
    getPaymentBreakdown: jest.Mock;
  };

  beforeEach(() => {
    service = {
      getStatistics: jest.fn().mockResolvedValue({ totalMembers: 1 }),
      getRevenueByMonth: jest.fn().mockResolvedValue([]),
      getMemberGrowth: jest.fn().mockResolvedValue([]),
      getPaymentBreakdown: jest.fn().mockResolvedValue([]),
    };
    controller = new DashboardController(
      service as unknown as DashboardService,
    );
  });

  it('delegates each endpoint to the matching service method', async () => {
    await expect(controller.getStatistics()).resolves.toEqual({
      totalMembers: 1,
    });
    await controller.getRevenueByMonth();
    await controller.getMemberGrowth();
    await controller.getPaymentBreakdown();

    expect(service.getStatistics).toHaveBeenCalled();
    expect(service.getRevenueByMonth).toHaveBeenCalled();
    expect(service.getMemberGrowth).toHaveBeenCalled();
    expect(service.getPaymentBreakdown).toHaveBeenCalled();
  });
});
