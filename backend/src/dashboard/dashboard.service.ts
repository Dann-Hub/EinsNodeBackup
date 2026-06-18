import { Injectable } from '@nestjs/common';
import { MembershipStatus, PaymentType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getStatistics() {
    const totalMembers = await this.prisma.member.count();

    const activeMembers = await this.prisma.member.count({
      where: {
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    const alumniMembers = await this.prisma.member.count({
      where: {
        membershipStatus: MembershipStatus.ALUMNI,
      },
    });

    const inactiveMembers = await this.prisma.member.count({
      where: {
        membershipStatus: MembershipStatus.INACTIVE,
      },
    });

    const payments = await this.prisma.payment.findMany();

    const totalRevenue = payments.reduce(
      (sum, payment) => sum + Number(payment.amount),
      0,
    );

    const currentMonth = new Date().getMonth();

    const currentYear = new Date().getFullYear();

    const startOfMonth = new Date(currentYear, currentMonth, 1);

    const newMembersThisMonth = await this.prisma.member.count({
      where: {
        createdAt: {
          gte: startOfMonth,
        },
      },
    });

    const newPaymentsThisMonth = await this.prisma.payment.count({
      where: {
        paymentDate: {
          gte: startOfMonth,
        },
      },
    });

    const monthlyRevenue = payments
      .filter((payment) => {
        const date = new Date(payment.paymentDate);

        return (
          date.getMonth() === currentMonth && date.getFullYear() === currentYear
        );
      })
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

    const duesRevenue = payments
      .filter((payment) => payment.paymentType === PaymentType.DUES)
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

    const donationRevenue = payments
      .filter((payment) => payment.paymentType === PaymentType.DONATION)
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

    const members = await this.prisma.member.findMany({
      include: {
        payments: true,
      },
    });

    const fullPaidMembers = members.filter((member) =>
      member.payments.some(
        (payment) =>
          payment.paymentType === 'DUES' && payment.paymentStatus === 'FULL',
      ),
    ).length;

    const partialPaidMembers = members.filter((member) =>
      member.payments.some(
        (payment) =>
          payment.paymentType === 'DUES' && payment.paymentStatus === 'PARTIAL',
      ),
    ).length;

    const unpaidMembers = members.filter(
      (member) =>
        !member.payments.some((payment) => payment.paymentType === 'DUES'),
    ).length;

    const byLevel = members.reduce(
      (acc, member) => {
        const key = member.level ?? 'Unknown';

        acc[key] = (acc[key] || 0) + 1;

        return acc;
      },
      {} as Record<string, number>,
    );

    const byDepartment = members.reduce(
      (acc, member) => {
        const key = member.department ?? 'Unknown';

        acc[key] = (acc[key] || 0) + 1;

        return acc;
      },
      {} as Record<string, number>,
    );

    const byProgramme = members.reduce(
      (acc, member) => {
        const key = member.programme ?? 'Unknown';

        acc[key] = (acc[key] || 0) + 1;

        return acc;
      },
      {} as Record<string, number>,
    );

    const paymentsByType = payments.reduce(
      (acc, payment) => {
        const key = payment.paymentType;

        acc[key] = (acc[key] || 0) + Number(payment.amount);

        return acc;
      },
      {} as Record<string, number>,
    );

    const topContributors = await this.prisma.payment.groupBy({
      by: ['memberId'],

      _sum: {
        amount: true,
      },

      orderBy: {
        _sum: {
          amount: 'desc',
        },
      },

      take: 10,
    });

    const topDonors = await Promise.all(
      topContributors.map(async (entry) => {
        const member = await this.prisma.member.findUnique({
          where: {
            id: entry.memberId,
          },

          select: {
            id: true,
            firstName: true,
            lastName: true,
            department: true,
            programme: true,
            level: true,
          },
        });

        return {
          member,
          total: Number(entry._sum.amount) || 0,
        };
      }),
    );

    const recentTransactions = await this.prisma.payment.findMany({
      take: 10,

      orderBy: {
        paymentDate: 'desc',
      },

      include: {
        member: {
          select: {
            firstName: true,
            lastName: true,
            department: true,
            level: true,
          },
        },

        recordedBy: {
          select: {
            email: true,
            role: true,
          },
        },
      },
    });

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
        byLevel,
        byDepartment,
        byProgramme,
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
      select: {
        amount: true,
        paymentDate: true,
      },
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
      month,
      revenue: revenue[index],
    }));
  }

  async getMemberGrowth() {
    const members = await this.prisma.member.findMany({
      select: {
        createdAt: true,
      },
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
      month,
      members: months[index],
    }));
  }

  async getPaymentBreakdown() {
    const dues = await this.prisma.payment.count({
      where: {
        paymentType: 'DUES',
      },
    });

    const donations = await this.prisma.payment.count({
      where: {
        paymentType: 'DONATION',
      },
    });

    return [
      {
        type: 'DUES',
        value: dues,
      },
      {
        type: 'DONATION',
        value: donations,
      },
    ];
  }
}
