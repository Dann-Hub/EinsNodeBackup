import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { Prisma } from '@prisma/client';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { RegisterDto } from './dto/register.dto';

// Mirrors MailService.sendBranded: renders the template against a stub
// catalog and hands the result to send(), so assertions on send() still see
// [to, subject, html] and templates get exercised rather than stubbed out.
const BRAND_STUB = {
  'brand.name': 'Test Association',
  'brand.siteUrl': 'https://test.example',
};

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
    member: {
      findUnique: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let jwtService: { signAsync: jest.Mock };
  let mail: { send: jest.Mock; sendBranded: jest.Mock };

  let passwordHash: string;
  const PASSWORD = 'correct-horse-battery';

  beforeAll(async () => {
    // Low cost factor keeps the test fast; compare() works regardless of cost.
    passwordHash = await bcrypt.hash(PASSWORD, 4);
  });

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      member: {
        // Default: the identifier has no pre-existing Member record.
        findUnique: jest.fn().mockResolvedValue(null),
      },
      $transaction: jest.fn(),
    };
    jwtService = { signAsync: jest.fn().mockResolvedValue('signed-jwt') };
    mail = {
      send: jest.fn().mockResolvedValue(true),
      sendBranded: jest.fn(
        (
          to: string,
          build: (b: Record<string, string>) => {
            subject: string;
            html: string;
          },
        ) => {
          const { subject, html } = build(BRAND_STUB);
          return mail.send(to, subject, html);
        },
      ),
    };
    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      mail as unknown as MailService,
    );
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  const registerDto = (overrides: Partial<RegisterDto> = {}): RegisterDto => ({
    identifier: 'ue123456',
    email: 'kofi@example.com',
    phone: '0244000000',
    password: PASSWORD,
    memberDetails: {
      firstName: 'Kofi',
      lastName: 'Mensah',
    },
    ...overrides,
  });

  describe('register', () => {
    const mockTransactionSuccess = () => {
      const tx = {
        member: {
          upsert: jest.fn().mockResolvedValue({ id: 'member-1' }),
        },
        user: {
          create: jest.fn().mockResolvedValue({
            id: 'user-1',
            email: 'kofi@example.com',
            password: 'hashed',
            userName: 'Kofi Mensah',
            memberId: 'member-1',
          }),
        },
      };
      prisma.$transaction.mockImplementation(
        (cb: (tx: unknown) => Promise<unknown>) => cb(tx),
      );
      return tx;
    };

    it('creates member and user, returning the user without the password', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      const tx = mockTransactionSuccess();

      const result = await service.register(registerDto());

      expect(result).not.toHaveProperty('password');
      expect(result).toMatchObject({ id: 'user-1', userName: 'Kofi Mensah' });

      // Identifier is normalized to uppercase; non-UA prefix means index number.
      const memberUpsert = tx.member.upsert.mock.calls[0][0];
      expect(memberUpsert.where).toEqual({ indexNumber: 'UE123456' });
      expect(memberUpsert.create.indexNumber).toBe('UE123456');

      // Full name is derived from member details.
      const userCreate = tx.user.create.mock.calls[0][0];
      expect(userCreate.data.userName).toBe('Kofi Mensah');
      // Password must be stored hashed, never in plaintext.
      expect(userCreate.data.password).not.toBe(PASSWORD);
      await expect(
        bcrypt.compare(PASSWORD, userCreate.data.password),
      ).resolves.toBe(true);
    });

    it('classifies levels 200-400 as CONTINUING, 100 as FRESHER, above 400 as ALUMNI', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      let tx = mockTransactionSuccess();

      await service.register(
        registerDto({
          memberDetails: {
            firstName: 'Kofi',
            lastName: 'Mensah',
            level: '300',
          },
        }),
      );
      expect(tx.member.upsert.mock.calls[0][0].create.memberCategory).toBe(
        'CONTINUING',
      );

      tx = mockTransactionSuccess();
      await service.register(
        registerDto({
          memberDetails: { firstName: 'Ama', lastName: 'Owusu', level: '100' },
        }),
      );
      expect(tx.member.upsert.mock.calls[0][0].create.memberCategory).toBe(
        'FRESHER',
      );

      tx = mockTransactionSuccess();
      await service.register(
        registerDto({
          memberDetails: {
            firstName: 'Yaw',
            lastName: 'Boateng',
            level: '500',
          },
        }),
      );
      expect(tx.member.upsert.mock.calls[0][0].create.memberCategory).toBe(
        'ALUMNI',
      );
    });

    it('falls back to the level already on file when the registrant omits it', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      // Pre-imported, unclaimed member at level 400.
      prisma.member.findUnique.mockResolvedValue({
        id: 'member-1',
        email: 'kofi@example.com',
        phone: null,
        level: '400',
      });
      prisma.user.findFirst.mockResolvedValue(null);
      const tx = mockTransactionSuccess();

      await service.register(registerDto());

      const memberUpsert = tx.member.upsert.mock.calls[0][0];
      expect(memberUpsert.update.memberCategory).toBe('CONTINUING');
    });

    it('leaves memberCategory untouched when no level is known', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      const tx = mockTransactionSuccess();

      await service.register(registerDto());

      expect(
        tx.member.upsert.mock.calls[0][0].create.memberCategory,
      ).toBeUndefined();
    });

    it('treats identifiers starting with UA as reference numbers', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      const tx = mockTransactionSuccess();

      await service.register(registerDto({ identifier: 'ua987654' }));

      const memberUpsert = tx.member.upsert.mock.calls[0][0];
      expect(memberUpsert.where).toEqual({ referenceNumber: 'UA987654' });
    });

    it('rejects an email already linked to a different identifier', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-9',
        member: { indexNumber: 'UE999999', referenceNumber: null },
      });

      await expect(service.register(registerDto())).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects an email held by an account with no linked member (staff takeover)', async () => {
      // Staff accounts created via POST /users have no memberId, so the
      // registration flow must not treat them as free to overwrite.
      prisma.user.findUnique.mockResolvedValue({
        id: 'admin-1',
        email: 'kofi@example.com',
        member: null,
      });

      await expect(service.register(registerDto())).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects an invalid gender value', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const dto = registerDto();
      dto.memberDetails.gender = 'OTHER';

      await expect(service.register(dto)).rejects.toThrow(BadRequestException);
    });

    it('maps Prisma unique-constraint violations to ConflictException', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.$transaction.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );

      await expect(service.register(registerDto())).rejects.toThrow(
        ConflictException,
      );
    });

    it('blocks registering an identifier already claimed by another account', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.member.findUnique.mockResolvedValue({
        id: 'member-1',
        email: 'kofi@example.com',
        phone: '0244000000',
      });
      // The member row is already linked to a user account.
      prisma.user.findFirst.mockResolvedValue({ id: 'other-user' });

      await expect(service.register(registerDto())).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('blocks claiming an existing member record with mismatched contact details', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.member.findUnique.mockResolvedValue({
        id: 'member-1',
        email: 'real-owner@example.com',
        phone: '0200111222',
      });
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.register(
          registerDto({ email: 'attacker@example.com', phone: '0555000111' }),
        ),
      ).rejects.toThrow(ConflictException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('allows claiming an unclaimed member record when a contact detail matches', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.member.findUnique.mockResolvedValue({
        id: 'member-1',
        email: 'kofi@example.com',
        phone: null,
      });
      prisma.user.findFirst.mockResolvedValue(null);
      mockTransactionSuccess();

      const result = await service.register(registerDto());

      expect(result).toMatchObject({ id: 'user-1' });
    });

    it('allows registering when the existing member record has no contact details on file', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.member.findUnique.mockResolvedValue({
        id: 'member-1',
        email: null,
        phone: null,
      });
      prisma.user.findFirst.mockResolvedValue(null);
      mockTransactionSuccess();

      await expect(service.register(registerDto())).resolves.toMatchObject({
        id: 'user-1',
      });
    });

    it('wraps unexpected errors in InternalServerErrorException', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.$transaction.mockRejectedValue(new Error('db exploded'));

      await expect(service.register(registerDto())).rejects.toThrow(
        InternalServerErrorException,
      );
    });
  });

  describe('login', () => {
    const storedUser = () => ({
      id: 'user-1',
      email: 'kofi@example.com',
      password: passwordHash,
      role: 'MEMBER',
      userName: 'Kofi Mensah',
      memberId: 'member-1',
    });

    it('returns a token and safe user object on valid credentials', async () => {
      prisma.user.findUnique.mockResolvedValue(storedUser());

      const result = await service.login({
        email: 'kofi@example.com',
        password: PASSWORD,
      });

      expect(result.token).toBe('signed-jwt');
      expect(result.user).toEqual({
        id: 'user-1',
        email: 'kofi@example.com',
        role: 'MEMBER',
        userName: 'Kofi Mensah',
        memberId: 'member-1',
      });
      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 'user-1',
        email: 'kofi@example.com',
        role: 'MEMBER',
        userName: 'Kofi Mensah',
      });
    });

    it('rejects an unknown email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'ghost@example.com', password: PASSWORD }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects a wrong password', async () => {
      prisma.user.findUnique.mockResolvedValue(storedUser());

      await expect(
        service.login({ email: 'kofi@example.com', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('googleLogin', () => {
    const CLIENT_ID = 'signin-client-id.apps.googleusercontent.com';

    const storedUser = (overrides: Record<string, unknown> = {}) => ({
      id: 'user-1',
      email: 'kofi@example.com',
      password: 'hashed',
      role: 'MEMBER',
      userName: 'Kofi Mensah',
      memberId: 'member-1',
      googleId: null,
      emailVerifiedAt: null,
      ...overrides,
    });

    const tokenPayload = (overrides: Record<string, unknown> = {}) => ({
      sub: 'google-sub-1',
      email: 'kofi@example.com',
      email_verified: true,
      given_name: 'Kofi',
      family_name: 'Mensah',
      ...overrides,
    });

    let verifyIdToken: jest.Mock;

    const mockVerifiedToken = (payload: Record<string, unknown>) => {
      verifyIdToken.mockResolvedValue({ getPayload: () => payload });
    };

    beforeEach(() => {
      process.env.GOOGLE_SIGNIN_CLIENT_ID = CLIENT_ID;
      verifyIdToken = jest.fn();
      (service as unknown as { googleClient: unknown }).googleClient = {
        verifyIdToken,
      };
    });

    afterEach(() => {
      delete process.env.GOOGLE_SIGNIN_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_ID;
    });

    it('fails with 503 when no Google client id is configured', async () => {
      delete process.env.GOOGLE_SIGNIN_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_ID;

      await expect(service.googleLogin('cred')).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(verifyIdToken).not.toHaveBeenCalled();
    });

    it('falls back to GOOGLE_CLIENT_ID (the shared Drive client) as the audience', async () => {
      delete process.env.GOOGLE_SIGNIN_CLIENT_ID;
      process.env.GOOGLE_CLIENT_ID = 'drive-client-id';
      mockVerifiedToken(tokenPayload());
      prisma.user.findUnique.mockResolvedValue(
        storedUser({ googleId: 'google-sub-1' }),
      );

      const result = await service.googleLogin('cred');

      expect(result.status).toBe('ok');
      expect(verifyIdToken).toHaveBeenCalledWith({
        idToken: 'cred',
        audience: 'drive-client-id',
      });
    });

    it('rejects a credential that fails Google verification', async () => {
      verifyIdToken.mockRejectedValue(new Error('bad token'));

      await expect(service.googleLogin('forged')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(verifyIdToken).toHaveBeenCalledWith({
        idToken: 'forged',
        audience: CLIENT_ID,
      });
    });

    it('rejects a token whose email is not verified', async () => {
      mockVerifiedToken(tokenPayload({ email_verified: false }));

      await expect(service.googleLogin('cred')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('logs in a user already linked by googleId without re-linking', async () => {
      mockVerifiedToken(tokenPayload());
      prisma.user.findUnique.mockResolvedValue(
        storedUser({ googleId: 'google-sub-1' }),
      );

      const result = await service.googleLogin('cred');

      expect(result.status).toBe('ok');
      if (result.status !== 'ok') return;
      expect(result.token).toBe('signed-jwt');
      expect(result.user).toEqual({
        id: 'user-1',
        email: 'kofi@example.com',
        role: 'MEMBER',
        userName: 'Kofi Mensah',
        memberId: 'member-1',
      });
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('links googleId on first Google sign-in matched by verified email', async () => {
      mockVerifiedToken(tokenPayload());
      prisma.user.findUnique.mockResolvedValue(null); // no googleId match
      prisma.user.findFirst.mockResolvedValue(storedUser());
      prisma.user.update.mockResolvedValue(
        storedUser({ googleId: 'google-sub-1' }),
      );

      const result = await service.googleLogin('cred');

      expect(result.status).toBe('ok');
      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: { email: { equals: 'kofi@example.com', mode: 'insensitive' } },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        // Google attests the email, so the link also marks it verified.
        data: { googleId: 'google-sub-1', emailVerifiedAt: expect.any(Date) },
      });
    });

    it('blocks email auto-link for staff accounts that never verified their email', async () => {
      // An admin typo'd the email at Add Staff: the mistyped address's owner
      // must not be able to claim the PATRON account via Google sign-in.
      mockVerifiedToken(tokenPayload());
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(
        storedUser({ role: 'PATRON', emailVerifiedAt: null }),
      );

      await expect(service.googleLogin('cred')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('auto-links staff once their email is verified (invite consumed)', async () => {
      mockVerifiedToken(tokenPayload());
      prisma.user.findUnique.mockResolvedValue(null);
      const verifiedAt = new Date('2026-07-01T00:00:00Z');
      prisma.user.findFirst.mockResolvedValue(
        storedUser({ role: 'PATRON', emailVerifiedAt: verifiedAt }),
      );
      prisma.user.update.mockResolvedValue(
        storedUser({
          role: 'PATRON',
          googleId: 'google-sub-1',
          emailVerifiedAt: verifiedAt,
        }),
      );

      const result = await service.googleLogin('cred');

      expect(result.status).toBe('ok');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { googleId: 'google-sub-1', emailVerifiedAt: verifiedAt },
      });
    });

    it('rejects when the email matches a user linked to a different Google account', async () => {
      mockVerifiedToken(tokenPayload());
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(
        storedUser({ googleId: 'someone-elses-sub' }),
      );

      await expect(service.googleLogin('cred')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });

    it('returns signup_required with the verified profile when no account exists', async () => {
      mockVerifiedToken(tokenPayload({ email: 'New.Student@Example.com' }));
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(null);

      const result = await service.googleLogin('cred');

      expect(result).toEqual({
        status: 'signup_required',
        profile: {
          email: 'new.student@example.com',
          firstName: 'Kofi',
          lastName: 'Mensah',
        },
      });
      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });
  });

  describe('forgotPassword', () => {
    it('returns a generic message for unknown emails without touching the DB', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const result = await service.forgotPassword({
        email: 'ghost@example.com',
      });

      expect(result.message).toMatch(/If an account exists/);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(mail.send).not.toHaveBeenCalled();
    });

    it('stores a reset token with an expiry for known emails', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'kofi@example.com',
      });
      prisma.user.update.mockResolvedValue({});

      const result = await service.forgotPassword({
        email: 'kofi@example.com',
      });

      // Same generic message — no user enumeration.
      expect(result.message).toMatch(/If an account exists/);
      const updateArgs = prisma.user.update.mock.calls[0][0];
      expect(updateArgs.where).toEqual({ id: 'user-1' });
      expect(updateArgs.data.resetToken).toEqual(expect.any(String));
      expect(updateArgs.data.resetTokenExpiry.getTime()).toBeGreaterThan(
        Date.now(),
      );

      // The reset link is emailed and carries the stored token.
      const [to, , html] = mail.send.mock.calls[0] as [string, string, string];
      expect(to).toBe('kofi@example.com');
      expect(html).toContain(
        `/reset-password?token=${updateArgs.data.resetToken}`,
      );
    });
  });

  describe('resetPassword', () => {
    it('rejects an invalid or expired token', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.resetPassword({ token: 'bad-token', newPassword: 'newpass1' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('hashes the new password and clears the token', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'user-1' });
      prisma.user.update.mockResolvedValue({});

      await service.resetPassword({
        token: 'good-token',
        newPassword: 'newpass1',
      });

      const updateArgs = prisma.user.update.mock.calls[0][0];
      expect(updateArgs.data.resetToken).toBeNull();
      expect(updateArgs.data.resetTokenExpiry).toBeNull();
      // Consuming an emailed token proves mailbox ownership.
      expect(updateArgs.data.emailVerifiedAt).toEqual(expect.any(Date));
      expect(updateArgs.data.password).not.toBe('newpass1');
      await expect(
        bcrypt.compare('newpass1', updateArgs.data.password),
      ).resolves.toBe(true);
    });
  });

  describe('updatePassword', () => {
    it('throws NotFound for a missing user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updatePassword('user-x', {
          currentPassword: PASSWORD,
          newPassword: 'newpass1',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects an incorrect current password', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        password: passwordHash,
      });

      await expect(
        service.updatePassword('user-1', {
          currentPassword: 'wrong',
          newPassword: 'newpass1',
        }),
      ).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('updates the password when the current password matches', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        password: passwordHash,
      });
      prisma.user.update.mockResolvedValue({});

      const result = await service.updatePassword('user-1', {
        currentPassword: PASSWORD,
        newPassword: 'newpass1',
      });

      expect(result.message).toMatch(/updated successfully/i);
      const updateArgs = prisma.user.update.mock.calls[0][0];
      await expect(
        bcrypt.compare('newpass1', updateArgs.data.password),
      ).resolves.toBe(true);
    });
  });
});
