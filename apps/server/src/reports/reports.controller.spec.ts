import { Response } from 'express';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

describe('ReportsController', () => {
  let controller: ReportsController;
  let service: {
    getMembersReport: jest.Mock;
    getPaymentsReport: jest.Mock;
    getSummary: jest.Mock;
    exportMembersByFilter: jest.Mock;
    exportPayments: jest.Mock;
  };
  let res: { setHeader: jest.Mock; send: jest.Mock };

  beforeEach(() => {
    service = {
      getMembersReport: jest.fn(),
      getPaymentsReport: jest.fn(),
      getSummary: jest.fn(),
      exportMembersByFilter: jest.fn(),
      exportPayments: jest.fn(),
    };
    res = { setHeader: jest.fn(), send: jest.fn() };
    controller = new ReportsController(service as unknown as ReportsService);
  });

  it('getSummary delegates to the service', async () => {
    const summary = { totalMembers: 5 };
    service.getSummary.mockResolvedValue(summary);

    await expect(controller.getSummary()).resolves.toBe(summary);
  });

  describe('exportMembers', () => {
    it('sanitizes the filename and streams the workbook', async () => {
      const buffer = Buffer.from('xlsx');
      service.exportMembersByFilter.mockResolvedValue(buffer);

      await controller.exportMembers(
        'DEPARTMENT',
        'CS',
        'CS Members 2026!',
        res as unknown as Response,
      );

      expect(service.exportMembersByFilter).toHaveBeenCalledWith(
        'DEPARTMENT',
        'CS',
      );
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="CS_Members_2026_.xlsx"',
      );
      expect(res.send).toHaveBeenCalledWith(buffer);
    });

    it('falls back to report.xlsx when no filename is given', async () => {
      service.exportMembersByFilter.mockResolvedValue(Buffer.from('xlsx'));

      await controller.exportMembers(
        'LEVEL',
        '300',
        undefined as unknown as string,
        res as unknown as Response,
      );

      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="report.xlsx"',
      );
    });
  });

  it('exportPayments streams the workbook with the xlsx content type', async () => {
    const buffer = Buffer.from('xlsx');
    service.exportPayments.mockResolvedValue(buffer);

    await controller.exportPayments(res as unknown as Response);

    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(res.send).toHaveBeenCalledWith(buffer);
  });
});
