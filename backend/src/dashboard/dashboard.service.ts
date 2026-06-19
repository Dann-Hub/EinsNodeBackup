import { Injectable } from '@nestjs/common';
import { MembershipStatus, PaymentType } from '@prisma/client';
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
      topContributors,
      recentTransactions,
    ] = await Promise.all([
      this.prisma.member.count(),
      this.prisma.member.count({
        where: { membershipStatus: MembershipStatus.ACTIVE },
      }),
      this.prisma.member.count({
        where: { membershipStatus: MembershipStatus.ALUMNI },
      }),
      this.prisma.member.count({
        where: { membershipStatus: MembershipStatus.INACTIVE },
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
      // Ensure the payment type is treated as a string key
      const typeKey = String(agg.paymentType);
      paymentsByType[typeKey] = amount;

      if (agg.paymentType === PaymentType.DUES) duesRevenue = amount;
      if (agg.paymentType === PaymentType.DONATION) donationRevenue = amount;
    });

    // FIX: Removed 'any[]' and explicitly typed the grouping parameter
    const formatGrouping = (
      grouping: Array<
        Record<string, unknown> & { _count: Record<string, number> }
      >,
      key: string,
    ) => {
      return grouping.reduce<Record<string, number>>((acc, item) => {
        const rawValue = item[key];

        // FIX: Safely check if the value is actually a string before using it as a key.
        // This completely prevents the "[object Object]" stringification bug.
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
      // Safe fallback in case a member was deleted but their payments remain
      member: topDonorProfiles.find((p) => p.id === entry.memberId) ?? null,
      total: Number(entry._sum.amount) || 0,
    }));

    return {
      members: {
        total: totalMembers,
        active: activeMembers,
        alumni: alumniMembers,
        inactive: inactiveMembers,
      },
      payments: {
        totalRevenue,
        thisMonth: monthlyRevenue,
        duesRevenue,
        donationRevenue,
      },
      academics: {
        // FIX: Removed 'as any' because TypeScript naturally accepts the Prisma type now!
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
    };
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
