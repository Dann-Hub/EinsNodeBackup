import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { MemberQueryDto } from './dto/member-query.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateMemberDto) {
    return this.prisma.member.create({
      data: dto,
    });
  }

  async findAll(query: MemberQueryDto) {
    const {
      page = 1,
      limit = 20,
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
    await this.findOne(id);

    return this.prisma.member.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    return this.prisma.member.delete({
      where: { id },
    });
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
