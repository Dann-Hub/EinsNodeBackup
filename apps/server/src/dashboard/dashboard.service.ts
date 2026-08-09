import { Injectable } from '@nestjs/common';
import { BillType, MembershipStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface GroupItem {
  [key: string]: unknown;
  memberCategory?: string;
  _count?: {
    _all?: number;
    id?: number;
    [key: string]: number | undefined;
  };
}

export interface NestedGroupResult {
  total: number;
  FRESHER: number;
  CONTINUING: number;
  ALUMNI: number;
}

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
      // MODIFIED: Group by both the primary field AND memberCategory
      membersByLevel,
      membersByDepartment,
      membersByGender,
      membersByProgramme,
      membersByCategoryAgg,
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

      // --- MODIFIED PRISMA QUERIES ---
      this.prisma.member.groupBy({
        by: ['level', 'memberCategory'],
        _count: { _all: true },
        orderBy: {
          level: 'asc', // <-- ADD THIS LINE
        },
      }),
      this.prisma.member.groupBy({
        by: ['department', 'memberCategory'],
        _count: { _all: true },
      }),
      this.prisma.member.groupBy({
        by: ['gender', 'memberCategory'],
        _count: { _all: true },
      }),
      this.prisma.member.groupBy({
        by: ['programme', 'memberCategory'],
        _count: { _all: true },
      }),
      this.prisma.member.groupBy({
        by: ['memberCategory'],
        _count: { memberCategory: true },
      }),
      // --------------------------------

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
              otherNames: true,
              lastName: true,
              department: true,
              level: true,
              gender: true,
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

    // Original single-level grouper (used for top-level memberCategory)
    const formatGrouping = (
      grouping: Array<
        Record<string, unknown> & { _count: Record<string, number> }
      >,
      key: string,
    ) => {
      return grouping.reduce<Record<string, number>>((acc, item) => {
        const rawValue = item[key];
        const name =
          typeof rawValue === 'string' && rawValue.trim() !== ''
            ? rawValue
            : 'Unknown';
        acc[name] = Number(item._count[key] ?? 0);
        return acc;
      }, {});
    };

    // --- NEW: Nested cross-reference grouper ---
    // --- ROBUST: Nested cross-reference grouper with case-normalization ---
    const formatNestedGrouping = (
      grouping: GroupItem[],
      primaryKey: string,
    ): Record<string, NestedGroupResult> => {
      return grouping.reduce<Record<string, NestedGroupResult>>((acc, item) => {
        const rawValue = item[primaryKey];

        // 🔥 MODIFIED: Safely handle both Strings and Numbers
        let mainCategoryName = 'Unknown';
        if (typeof rawValue === 'string' && rawValue.trim() !== '') {
          mainCategoryName = rawValue.trim();
        } else if (typeof rawValue === 'number') {
          mainCategoryName = String(rawValue);
        }

        const subCategory = String(
          item.memberCategory || 'UNKNOWN',
        ).toUpperCase();

        const countField = item._count
          ? (item._count._all ??
            item._count.id ??
            Object.values(item._count)[0])
          : 0;
        const count = Number(countField) || 0;

        if (!acc[mainCategoryName]) {
          acc[mainCategoryName] = {
            total: 0,
            FRESHER: 0,
            CONTINUING: 0,
            ALUMNI: 0,
          };
        }

        acc[mainCategoryName].total += count;

        if (subCategory === 'FRESHER') {
          acc[mainCategoryName].FRESHER += count;
        } else if (subCategory === 'CONTINUING') {
          acc[mainCategoryName].CONTINUING += count;
        } else if (subCategory === 'ALUMNI') {
          acc[mainCategoryName].ALUMNI += count;
        }

        return acc;
      }, {});
    };
    // -------------------------------------------

    const topDonorIds = topContributors.map((c) => c.memberId);
    const topDonorProfiles = await this.prisma.member.findMany({
      where: { id: { in: topDonorIds } },
      select: {
        id: true,
        firstName: true,
        otherNames: true,
        lastName: true,
        department: true,
        programme: true,
        level: true,
        gender: true,
      },
    });

    const topDonors = topContributors.map((entry) => ({
      member: topDonorProfiles.find((p) => p.id === entry.memberId) ?? null,
      total: Number(entry._sum.amount) || 0,
    }));

    const bills = await this.getBillStatistics(startOfMonth);

    // --- NEW: Force Sort byLevel keys numerically ---
    const rawByLevel = formatNestedGrouping(membersByLevel, 'level');
    const sortedByLevel = Object.fromEntries(
      Object.entries(rawByLevel).sort(([keyA], [keyB]) => {
        // Extracts the number (e.g., "100" -> 100, "Level 200" -> 200)
        const numA = parseInt(keyA.replace(/\D/g, ''), 10);
        const numB = parseInt(keyB.replace(/\D/g, ''), 10);

        // If both are numbers, sort 100 -> 200 -> 300 -> 400
        if (!isNaN(numA) && !isNaN(numB)) return numA - numB;

        // Put numbers before strings (so "100" comes before "Unknown")
        if (!isNaN(numA)) return -1;
        if (!isNaN(numB)) return 1;

        // Alphabetical fallback for strings
        return keyA.localeCompare(keyB);
      }),
    );
    // ------------------------------------------------

    return {
      members: {
        total: totalMembers,
        active: activeMembers,
        alumni: alumniMembers,
        inactive: inactiveMembers,
        byCategory: formatGrouping(membersByCategoryAgg, 'memberCategory'),
      },
      payments: {
        totalRevenue,
        thisMonth: monthlyRevenue,
        duesRevenue,
        donationRevenue,
      },
      academics: {
        // USE THE NEWLY SORTED OBJECT HERE
        byLevel: sortedByLevel,
        byDepartment: formatNestedGrouping(membersByDepartment, 'department'),
        byProgramme: formatNestedGrouping(membersByProgramme, 'programme'),
        byGender: formatNestedGrouping(membersByGender, 'gender'),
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
        // A SELECTIVE bill applies only to the members an admin assigned it
        // to; scoping it by level (empty levels = everyone) would count the
        // whole membership as owing it and report compliance as 12/2000
        // instead of 12/12.
        const memberScope: Prisma.MemberWhereInput =
          bill.type === BillType.SELECTIVE
            ? { selectiveBills: { some: { billConfigurationId: bill.id } } }
            : bill.levels.length > 0
              ? { level: { in: bill.levels } }
              : {};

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
