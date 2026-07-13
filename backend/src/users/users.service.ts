import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MailService } from '../mail/mail.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserQueryDto } from './dto/user-query.dto';
import { Request } from 'express';

export interface ActiveUser {
  id: string;
  email: string;
  userName?: string;
  role?: string;
}

// SECURITY: never select `password` (a bcrypt hash) into an API response —
// findAll/findOne used to return the full User row, hash included.
const SAFE_USER_SELECT = {
  id: true,
  email: true,
  userName: true,
  role: true,
  memberId: true,
  photoUrl: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type SafeUser = Prisma.UserGetPayload<{
  select: typeof SAFE_USER_SELECT;
}>;

// List view adds a summary of the linked member and their current positions
// (so the UI can badge executives) — still never the password hash.
const USER_LIST_SELECT = {
  ...SAFE_USER_SELECT,
  member: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      indexNumber: true,
      referenceNumber: true,
      executiveTerms: {
        where: { isCurrent: true },
        select: { position: { select: { title: true } } },
      },
    },
  },
} satisfies Prisma.UserSelect;

export type UserListItem = Prisma.UserGetPayload<{
  select: typeof USER_LIST_SELECT;
}>;

export interface UserListResult {
  data: UserListItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    // Tab badge counts — they respect the active search so the tabs always
    // reflect what the search would show, but ignore tab/linked filters.
    counts: {
      all: number;
      admins: number;
      patrons: number;
      members: number;
      executives: number;
      unlinked: number;
    };
  };
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly mail: MailService,
  ) {}

  /**
   * Admin-created staff accounts (patron by default). Patrons are staff
   * advisors, NOT members — no Member record is created or linkable here;
   * member accounts only ever come from self-registration.
   *
   * If no password is supplied, the account starts with an unusable random
   * password and the new staff member is emailed an invite (a 7-day
   * set-password link riding the reset-token flow). Consuming it marks the
   * email verified, which is what unlocks Google sign-in for staff — so a
   * mistyped email yields a dead account, not a stranger's staff session.
   * Supplying a password keeps the old hand-it-over behavior.
   */
  async create(
    dto: CreateUserDto,
    activeUser: ActiveUser,
    req: Request,
  ): Promise<SafeUser & { inviteSent?: boolean }> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    const invite = dto.password
      ? null
      : {
          token: crypto.randomBytes(32).toString('hex'),
          expiry: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        };
    const password = await bcrypt.hash(
      dto.password ?? this.generatePassword(),
      10,
    );
    const role = dto.role ?? UserRole.PATRON;

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        userName: dto.userName,
        password,
        role,
        ...(invite
          ? { resetToken: invite.token, resetTokenExpiry: invite.expiry }
          : {}),
      },
      select: SAFE_USER_SELECT,
    });

    let inviteSent: boolean | undefined;
    if (invite) {
      const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:3000';
      const inviteUrl = `${frontendUrl}/reset-password?token=${invite.token}`;
      inviteSent = await this.mail.send(
        user.email,
        'You have been invited to the GESA-UENR portal',
        `<p>Hello ${dto.userName},</p>
         <p>An administrator created a <strong>${role}</strong> account for you on the GESA-UENR portal.</p>
         <p>Set your password using the link below (valid for 7 days):</p>
         <p><a href="${inviteUrl}">Set your password</a></p>
         <p>If you weren't expecting this, you can ignore this email.</p>`,
      );
      if (!inviteSent && process.env.NODE_ENV !== 'production') {
        // Dev convenience only — never log live invite links in production.
        this.logger.log(`Invite link (mail not configured): ${inviteUrl}`);
      }
    }

    void this.auditLogs
      .createLog(
        'CREATE',
        'USER',
        activeUser,
        user.id,
        `Created ${role} account: ${user.email}`,
        { after: user },
        req,
      )
      .catch((err: unknown) => {
        this.logger.error(
          `Audit log failed for user creation ${user.id}`,
          err instanceof Error ? err.stack : String(err),
        );
      });

    this.logger.log(
      `${role} account created: ${user.email}${invite ? ` (invite ${inviteSent ? 'emailed' : 'NOT sent — mail unconfigured'})` : ''}`,
    );

    return invite ? { ...user, inviteSent } : user;
  }

  /** Random password satisfying the register-flow strength rules. */
  private generatePassword(): string {
    // base64url gives upper/lower/digits; the suffix guarantees a symbol
    // plus each required class even in an unlucky draw.
    return `${crypto.randomBytes(9).toString('base64url')}aA1!`;
  }

  async findAll(query: UserQueryDto): Promise<UserListResult> {
    const {
      page = 1,
      limit = 20,
      search,
      tab = 'all',
      linked,
      sortBy = 'createdAt',
      order = 'desc',
    } = query;

    // Search spans the account (email/display name) and the linked member
    // (name + index/reference number) so admins can find people either way.
    const searchWhere: Prisma.UserWhereInput = search
      ? {
          OR: [
            { email: { contains: search, mode: 'insensitive' } },
            { userName: { contains: search, mode: 'insensitive' } },
            {
              member: {
                OR: [
                  { firstName: { contains: search, mode: 'insensitive' } },
                  { lastName: { contains: search, mode: 'insensitive' } },
                  { indexNumber: { contains: search, mode: 'insensitive' } },
                  {
                    referenceNumber: { contains: search, mode: 'insensitive' },
                  },
                ],
              },
            },
          ],
        }
      : {};

    const isExecutive: Prisma.UserWhereInput = {
      member: { executiveTerms: { some: { isCurrent: true } } },
    };

    const tabWhere: Prisma.UserWhereInput =
      tab === 'admins'
        ? { role: 'ADMIN' }
        : tab === 'patrons'
          ? { role: 'PATRON' }
          : tab === 'members'
            ? { role: 'MEMBER' }
            : tab === 'executives'
              ? isExecutive
              : tab === 'unlinked'
                ? { memberId: null }
                : {};

    const linkedWhere: Prisma.UserWhereInput =
      linked === 'linked'
        ? { memberId: { not: null } }
        : linked === 'unlinked'
          ? { memberId: null }
          : {};

    const where: Prisma.UserWhereInput = {
      AND: [searchWhere, tabWhere, linkedWhere],
    };

    const [data, total, all, roleCounts, executives, unlinked] =
      await Promise.all([
        this.prisma.user.findMany({
          select: USER_LIST_SELECT,
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { [sortBy]: order },
        }),
        this.prisma.user.count({ where }),
        this.prisma.user.count({ where: searchWhere }),
        this.prisma.user.groupBy({
          by: ['role'],
          where: searchWhere,
          _count: { _all: true },
        }),
        this.prisma.user.count({
          where: { AND: [searchWhere, isExecutive] },
        }),
        this.prisma.user.count({
          where: { AND: [searchWhere, { memberId: null }] },
        }),
      ]);

    const byRole = Object.fromEntries(
      roleCounts.map((r) => [r.role, r._count._all]),
    );

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        counts: {
          all,
          admins: byRole.ADMIN ?? 0,
          patrons: byRole.PATRON ?? 0,
          members: byRole.MEMBER ?? 0,
          executives,
          unlinked,
        },
      },
    };
  }

  async findOne(id: string): Promise<SafeUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: SAFE_USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return user;
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    activeUser: ActiveUser,
    req: Request,
  ): Promise<SafeUser> {
    const beforeState = await this.findOne(id);

    // Lockout guard: the acting admin can't demote themselves — with
    // SUPER_ADMIN gone, an org could otherwise strip its last admin.
    if (id === activeUser.id && dto.role && dto.role !== beforeState.role) {
      throw new ForbiddenException('You cannot change your own role.');
    }

    // ADMIN and PATRON are staff roles, not member roles: a member-linked
    // account can never hold either, and a staff account can never gain a
    // member link. Admin creates staff accounts via POST /users instead.
    const STAFF_ROLES: UserRole[] = [UserRole.ADMIN, UserRole.PATRON];
    const targetRole = dto.role ?? beforeState.role;
    const targetMemberId =
      dto.memberId !== undefined ? dto.memberId : beforeState.memberId;
    if (STAFF_ROLES.includes(targetRole) && targetMemberId) {
      throw new BadRequestException(
        'Admin and patron are staff roles — a member-linked account cannot hold them. Create a dedicated staff account instead.',
      );
    }

    let updatedUser: SafeUser;
    try {
      updatedUser = await this.prisma.user.update({
        where: { id },
        data: dto,
        select: SAFE_USER_SELECT,
      });
    } catch (error) {
      // A changed email colliding with another account, or a memberId already
      // linked elsewhere, hits the unique index (P2002); an unknown memberId
      // hits the FK (P2003). Surface both as clean 4xx instead of a raw 500.
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException(
            'That email or member is already linked to another account.',
          );
        }
        if (error.code === 'P2003') {
          throw new BadRequestException('The specified member does not exist.');
        }
      }
      throw error;
    }

    // FIX: Realigned arguments to match the updated createLog signature (req is now 7th)
    void this.auditLogs
      .createLog(
        'UPDATE',
        'USER',
        activeUser,
        id, // entityId (4th)
        `Updated user profile: ${updatedUser.email}`, // description (5th)
        { before: beforeState, after: updatedUser }, // snapshots (6th)
        req, // req (7th)
      )
      .catch((err: unknown) => {
        this.logger.error(
          `Audit log failed for user update ${id}`,
          err instanceof Error ? err.stack : String(err),
        );
      });

    this.logger.log(`User updated: ${updatedUser.email}`);

    return updatedUser;
  }

  async remove(
    id: string,
    activeUser: ActiveUser,
    req: Request,
  ): Promise<void> {
    // Same lockout guard as role changes: no deleting your own account.
    if (id === activeUser.id) {
      throw new ForbiddenException('You cannot delete your own account.');
    }

    const user = await this.findOne(id);

    await this.prisma.user.delete({
      where: { id },
    });

    // FIX: Realigned arguments to match the updated createLog signature (req is now 7th)
    void this.auditLogs
      .createLog(
        'DELETE',
        'USER',
        activeUser,
        id, // entityId (4th)
        `Deleted user: ${user.email}`, // description (5th)
        { before: user, after: null }, // snapshots (6th)
        req, // req (7th)
      )
      .catch((err: unknown) => {
        this.logger.error(
          `Audit log failed for user deletion ${id}`,
          err instanceof Error ? err.stack : String(err),
        );
      });

    this.logger.log(`User deleted: ${user.email}`);
  }
}
