import { Injectable } from '@nestjs/common';
import { MembershipStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getStatistics() {
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    const startOfMonth = new Date(currentYear, currentMonth, 1);

    const [
      totalMembers,
      activeMembers,
      alumniMembers,
      inactiveMembers,
      newMembersThisMonth,
      newPaymentsThisMonth,
      totalRevenueAgg,
      monthlyRevenueAgg,
      revenueByTypeAgg,
      fullPaidMembers,
      partialPaidMembers,
      unpaidMembers,
      membersByLevel,
      membersByDepartment,
      membersByProgramme,
      membersByCategoryAgg, // NEW: Added variable to extract the category grouping
      topContributors,
      recentTransactions,
    ] = await Promise.all([
      this.prisma.member.count(),
      this.prisma.member.count({
        where: { membershipStatus: MembershipStatus.ACTIVE },
      }),
      this.prisma.member.count({
        where: { membershipStatus: MembershipStatus.GRADUATE },
      }),
      this.prisma.member.count({
        where: { membershipStatus: MembershipStatus.SUSPENDED },
      }),

      this.prisma.member.count({ where: { createdAt: { gte: startOfMonth } } }),
      this.prisma.payment.count({
        where: { paymentDate: { gte: startOfMonth } },
      }),

      this.prisma.payment.aggregate({ _sum: { amount: true } }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: { paymentDate: { gte: startOfMonth } },
      }),
      this.prisma.payment.groupBy({
        by: ['paymentType'],
        _sum: { amount: true },
      }),

      this.prisma.member.count({
        where: {
          payments: { some: { paymentType: 'DUES', paymentStatus: 'FULL' } },
        },
      }),
      this.prisma.member.count({
        where: {
          payments: { some: { paymentType: 'DUES', paymentStatus: 'PARTIAL' } },
        },
      }),
      this.prisma.member.count({
        where: { payments: { none: { paymentType: 'DUES' } } },
      }),

      this.prisma.member.groupBy({ by: ['level'], _count: { level: true } }),
      this.prisma.member.groupBy({
        by: ['department'],
        _count: { department: true },
      }),
      this.prisma.member.groupBy({
        by: ['programme'],
        _count: { programme: true },
      }),

      // NEW: Added the Prisma query to group by your new memberCategory enum
      this.prisma.member.groupBy({
        by: ['memberCategory'],
        _count: { memberCategory: true },
      }),

      this.prisma.payment.groupBy({
        by: ['memberId'],
        _sum: { amount: true },
        orderBy: { _sum: { amount: 'desc' } },
        take: 10,
      }),

      this.prisma.payment.findMany({
        take: 10,
        orderBy: { paymentDate: 'desc' },
        include: {
          member: {
            select: {
              firstName: true,
              lastName: true,
              department: true,
              level: true,
            },
          },
          recordedBy: { select: { email: true, role: true } },
        },
      }),
    ]);

    const totalRevenue = Number(totalRevenueAgg._sum.amount) || 0;
    const monthlyRevenue = Number(monthlyRevenueAgg._sum.amount) || 0;

    let duesRevenue = 0;
    let donationRevenue = 0;
    const paymentsByType: Record<string, number> = {};

    revenueByTypeAgg.forEach((agg) => {
      const amount = Number(agg._sum.amount) || 0;
      const typeKey = String(agg.paymentType);
      paymentsByType[typeKey] = amount;

      if (agg.paymentType === 'DUES') duesRevenue = amount;
      if (agg.paymentType === 'DONATION') donationRevenue = amount;
    });

    const formatGrouping = (
      grouping: Array<
        Record<string, unknown> & { _count: Record<string, number> }
      >,
      key: string,
    ) => {
      return grouping.reduce<Record<string, number>>((acc, item) => {
        const rawValue = item[key];
        const name = typeof rawValue === 'string' ? rawValue : 'Unknown';
        acc[name] = Number(item._count[key] ?? 0);
        return acc;
      }, {});
    };

    const topDonorIds = topContributors.map((c) => c.memberId);
    const topDonorProfiles = await this.prisma.member.findMany({
      where: { id: { in: topDonorIds } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        department: true,
        programme: true,
        level: true,
      },
    });

    const topDonors = topContributors.map((entry) => ({
      member: topDonorProfiles.find((p) => p.id === entry.memberId) ?? null,
      total: Number(entry._sum.amount) || 0,
    }));

    const bills = await this.getBillStatistics(startOfMonth);

    return {
      members: {
        total: totalMembers,
        active: activeMembers,
        alumni: alumniMembers,
        inactive: inactiveMembers,
        // NEW: Formatted the category payload and attached it to the members object
        byCategory: formatGrouping(membersByCategoryAgg, 'memberCategory'),
      },
      payments: {
        totalRevenue,
        thisMonth: monthlyRevenue,
        duesRevenue,
        donationRevenue,
      },
      academics: {
        byLevel: formatGrouping(membersByLevel, 'level'),
        byDepartment: formatGrouping(membersByDepartment, 'department'),
        byProgramme: formatGrouping(membersByProgramme, 'programme'),
      },
      dues: {
        fullPaidMembers,
        partialPaidMembers,
        unpaidMembers,
      },
      activity: {
        newMembersThisMonth,
        newPaymentsThisMonth,
      },
      topDonors,
      recentTransactions,
      paymentsByType,
      bills,
    };
  }

  /**
   * Per-bill revenue and compliance for the active academic year's bills.
   * Payment.paymentType carries the bill's itemName (see the /pay flow), so
   * each bill is matched by (itemName, year) case-insensitively. Bills with a
   * non-empty `levels` list only apply to members at those levels, so member
   * counts are scoped accordingly.
   */
  private async getBillStatistics(startOfMonth: Date) {
    const activeYear = await this.prisma.academicYear.findFirst({
      where: { isActive: true },
    });

    const billConfigs = await this.prisma.billConfiguration.findMany({
      where: activeYear ? { year: activeYear.name } : { isActive: true },
      orderBy: [{ amount: 'desc' }, { itemName: 'asc' }],
    });

    return Promise.all(
      billConfigs.map(async (bill) => {
        const billPaymentWhere = {
          paymentType: { equals: bill.itemName, mode: 'insensitive' as const },
          academicYear: bill.year,
        };
        const memberScope =
          bill.levels.length > 0 ? { level: { in: bill.levels } } : {};

        const [
          revenueAgg,
          monthRevenueAgg,
          applicableMembers,
          fullPaidMembers,
          partialPaidMembers,
          unpaidMembers,
        ] = await Promise.all([
          this.prisma.payment.aggregate({
            _sum: { amount: true },
            where: billPaymentWhere,
          }),
          this.prisma.payment.aggregate({
            _sum: { amount: true },
            where: { ...billPaymentWhere, paymentDate: { gte: startOfMonth } },
          }),
          this.prisma.member.count({ where: memberScope }),
          this.prisma.member.count({
            where: {
              ...memberScope,
              payments: {
                some: { ...billPaymentWhere, paymentStatus: 'FULL' },
              },
            },
          }),
          this.prisma.member.count({
            where: {
              ...memberScope,
              payments: {
                some: { ...billPaymentWhere, paymentStatus: 'PARTIAL' },
                none: { ...billPaymentWhere, paymentStatus: 'FULL' },
              },
            },
          }),
          this.prisma.member.count({
            where: { ...memberScope, payments: { none: billPaymentWhere } },
          }),
        ]);

        return {
          id: bill.id,
          itemName: bill.itemName,
          year: bill.year,
          amount: bill.amount !== null ? Number(bill.amount) : null,
          levels: bill.levels,
          revenue: Number(revenueAgg._sum.amount) || 0,
          revenueThisMonth: Number(monthRevenueAgg._sum.amount) || 0,
          compliance: {
            applicableMembers,
            fullPaidMembers,
            partialPaidMembers,
            unpaidMembers,
          },
        };
      }),
    );
  }

  async getRevenueByMonth() {
    const payments = await this.prisma.payment.findMany({
      select: { amount: true, paymentDate: true },
    });

    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    const revenue = Array(12).fill(0);

    payments.forEach((payment) => {
      const month = new Date(payment.paymentDate).getMonth();
      revenue[month] += Number(payment.amount);
    });

    return months.map((month, index) => ({
      month: String(month),
      revenue: Number(revenue[index]),
    }));
  }

  async getMemberGrowth() {
    const members = await this.prisma.member.findMany({
      select: { createdAt: true },
    });

    const months = Array(12).fill(0);

    members.forEach((member) => {
      const month = new Date(member.createdAt).getMonth();
      months[month]++;
    });

    return [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ].map((month, index) => ({
      month: String(month),
      members: Number(months[index]),
    }));
  }

  async getPaymentBreakdown() {
    const [dues, donations] = await Promise.all([
      this.prisma.payment.count({ where: { paymentType: 'DUES' } }),
      this.prisma.payment.count({ where: { paymentType: 'DONATION' } }),
    ]);

    return [
      { type: 'DUES', value: Number(dues) },
      { type: 'DONATION', value: Number(donations) },
    ];
  }
}
