import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { MemberQueryDto } from './dto/member-query.dto';
import { Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async create(dto: CreateMemberDto) {
    const member = await this.prisma.member.create({
      data: dto,
    });

    await this.auditLogs.createLog(
      'CREATE',
      'MEMBER',
      undefined,
      member.id,
      `Created member ${member.firstName} ${member.lastName}`,
    );

    return member;
  }

  async uploadPhoto(id: string, filename: string) {
    await this.findOne(id);
    return this.prisma.member.update({
      where: {
        id,
      },

      data: {
        photoUrl: `/uploads/${filename}`,
      },
    });
  }

  async findAll(query: MemberQueryDto) {
    const {
      page = 1,
      limit = 20,
      search,
      programme,
      department,
      level,
      membershipStatus,
    } = query;

    const where: Prisma.MemberWhereInput = {
      ...(programme && { programme }),
      ...(department && { department }),
      ...(level && { level }),
      ...(membershipStatus && {
        membershipStatus,
      }),

      ...(search && {
        OR: [
          {
            firstName: {
              contains: search,
              mode: 'insensitive',
            },
          },

          {
            lastName: {
              contains: search,
              mode: 'insensitive',
            },
          },

          {
            indexNumber: {
              contains: search,
              mode: 'insensitive',
            },
          },

          {
            email: {
              contains: search,
              mode: 'insensitive',
            },
          },
        ],
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.member.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: {
          createdAt: 'desc',
        },
      }),

      this.prisma.member.count({
        where,
      }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const member = await this.prisma.member.findUnique({
      where: { id },
    });

    if (!member) {
      throw new NotFoundException('Member not found');
    }

    return member;
  }

  async update(id: string, dto: UpdateMemberDto) {
    const member = await this.findOne(id);

    const updatedMember = await this.prisma.member.update({
      where: { id },
      data: dto,
    });

    await this.auditLogs.createLog(
      'UPDATE',
      'MEMBER',
      undefined,
      member.id,
      `Updated member ${member.firstName} ${member.lastName}`,
    );

    return updatedMember;
  }

  async remove(id: string) {
    const member = await this.findOne(id);

    await this.prisma.member.delete({
      where: { id },
    });

    await this.auditLogs.createLog(
      'DELETE',
      'MEMBER',
      undefined,
      member.id,
      `Deleted member ${member.firstName} ${member.lastName}`,
    );

    return {
      message: 'Member deleted successfully',
    };
  }

  async getPaymentHistory(id: string) {
    const member = await this.prisma.member.findUnique({
      where: { id },

      include: {
        payments: {
          orderBy: {
            paymentDate: 'desc',
          },
        },
      },
    });

    if (!member) {
      throw new NotFoundException('Member not found');
    }

    const totalPaid = member.payments.reduce(
      (sum, payment) => sum + Number(payment.amount),
      0,
    );

    const duesPaid = member.payments
      .filter((payment) => payment.paymentType === 'DUES')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

    const donations = member.payments
      .filter((payment) => payment.paymentType === 'DONATION')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

    const fullPayments = member.payments.filter(
      (payment) => payment.paymentStatus === 'FULL',
    ).length;

    const partialPayments = member.payments.filter(
      (payment) => payment.paymentStatus === 'PARTIAL',
    ).length;

    return {
      member: {
        id: member.id,
        firstName: member.firstName,
        lastName: member.lastName,
        indexNumber: member.indexNumber,
        department: member.department,
        programme: member.programme,
        level: member.level,
      },

      summary: {
        totalPayments: member.payments.length,
        totalPaid,
        duesPaid,
        donations,
        fullPayments,
        partialPayments,
        lastPayment:
          member.payments.length > 0 ? member.payments[0].paymentDate : null,
      },

      payments: member.payments,
    };
  }
}
