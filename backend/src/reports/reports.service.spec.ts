import { ReportsService } from './reports.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ReportsService', () => {
  let service: ReportsService;
  let prisma: {
    member: { count: jest.Mock; findMany: jest.Mock };
    payment: { count: jest.Mock; findMany: jest.Mock };
    event: { count: jest.Mock };
    announcement: { count: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      member: { count: jest.fn(), findMany: jest.fn() },
      payment: { count: jest.fn(), findMany: jest.fn() },
      event: { count: jest.fn() },
      announcement: { count: jest.fn() },
    };
    service = new ReportsService(prisma as unknown as PrismaService);
  });

  describe('getSummary', () => {
    it('aggregates counts across members, payments, events and announcements', async () => {
      prisma.member.count
        .mockResolvedValueOnce(120) // total
        .mockResolvedValueOnce(100) // active
        .mockResolvedValueOnce(15); // alumni
      prisma.payment.count.mockResolvedValue(340);
      prisma.event.count.mockResolvedValue(8);
      prisma.announcement.count.mockResolvedValue(12);

      const result = await service.getSummary();

      expect(result).toEqual({
        totalMembers: 120,
        activeMembers: 100,
        alumniMembers: 15,
        totalPayments: 340,
        totalEvents: 8,
        totalAnnouncements: 12,
      });
    });
  });

  describe('exportMembersByFilter', () => {
    beforeEach(() => {
      prisma.member.findMany.mockResolvedValue([
        {
          firstName: 'Ama',
          lastName: 'Owusu',
          indexNumber: 'UE123456',
          referenceNumber: null,
          memberCategory: 'CONTINUING',
          level: '300',
          department: 'CS',
        },
      ]);
    });

    it('maps each filter type onto the correct member field', async () => {
      await service.exportMembersByFilter('DEPARTMENT', 'CS');
      expect(prisma.member.findMany).toHaveBeenLastCalledWith({
        where: { department: 'CS' },
      });

      await service.exportMembersByFilter('LEVEL', '300');
      expect(prisma.member.findMany).toHaveBeenLastCalledWith({
        where: { level: '300' },
      });

      await service.exportMembersByFilter('CATEGORY', 'ALUMNI');
      expect(prisma.member.findMany).toHaveBeenLastCalledWith({
        where: { memberCategory: 'ALUMNI' },
      });
    });

    it('exports all members when no filter is given and returns an xlsx buffer', async () => {
      const buffer = await service.exportMembersByFilter();

      expect(prisma.member.findMany).toHaveBeenCalledWith({ where: {} });
      // XLSX files are zip archives: they start with "PK".
      const bytes = Buffer.from(buffer as unknown as ArrayBuffer);
      expect(bytes.subarray(0, 2).toString()).toBe('PK');
    });
  });
});
