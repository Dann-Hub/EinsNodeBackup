import { Response } from 'express';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { RegisterDto } from './dto/register.dto';
import { AuthUser } from './interfaces/auth-user.interface';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: {
    register: jest.Mock;
    login: jest.Mock;
    forgotPassword: jest.Mock;
    resetPassword: jest.Mock;
    updatePassword: jest.Mock;
  };
  let gateway: { emitAdminUpdate: jest.Mock };
  let auditLogs: { createLog: jest.Mock };
  let res: { cookie: jest.Mock; clearCookie: jest.Mock };

  const user = {
    id: 'u1',
    email: 'kofi@example.com',
    userName: 'Kofi Mensah',
  };

  beforeEach(() => {
    authService = {
      register: jest.fn(),
      login: jest.fn(),
      forgotPassword: jest.fn(),
      resetPassword: jest.fn(),
      updatePassword: jest.fn(),
    };
    gateway = { emitAdminUpdate: jest.fn() };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    res = { cookie: jest.fn(), clearCookie: jest.fn() };
    controller = new AuthController(
      authService as unknown as AuthService,
      gateway as unknown as DashboardGateway,
      auditLogs as unknown as AuditLogsService,
    );
  });

  describe('register', () => {
    it('returns the new user, audits the registration and pings the dashboard', async () => {
      authService.register.mockResolvedValue(user);

      const result = await controller.register({} as RegisterDto);

      expect(result).toBe(user);
      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'REGISTER',
        'USER',
        expect.objectContaining({ id: 'u1' }),
        'u1',
        expect.stringContaining('kofi@example.com'),
      );
      expect(gateway.emitAdminUpdate).toHaveBeenCalled();
    });

    it('survives a websocket failure without failing the request', async () => {
      authService.register.mockResolvedValue(user);
      gateway.emitAdminUpdate.mockImplementation(() => {
        throw new Error('socket down');
      });
      jest.spyOn(console, 'error').mockImplementation(() => undefined);

      await expect(controller.register({} as RegisterDto)).resolves.toBe(user);
    });
  });

  describe('login', () => {
    it('sets the token as an httpOnly cookie and returns only the user', async () => {
      authService.login.mockResolvedValue({ token: 'jwt-token', user });

      const result = await controller.login(
        { email: user.email, password: 'pw' },
        res as unknown as Response,
      );

      expect(result).toEqual({ user });
      expect(res.cookie).toHaveBeenCalledWith(
        'access_token',
        'jwt-token',
        expect.objectContaining({ httpOnly: true, sameSite: 'lax' }),
      );
    });
  });

  describe('logout', () => {
    it('clears the access token cookie', () => {
      const result = controller.logout(
        res as unknown as Response,
        user as AuthUser,
      );

      expect(res.clearCookie).toHaveBeenCalledWith(
        'access_token',
        expect.objectContaining({ httpOnly: true }),
      );
      expect(result.message).toMatch(/logged out/i);
    });
  });

  describe('updatePassword', () => {
    it('delegates with the authenticated user id', async () => {
      authService.updatePassword.mockResolvedValue({ message: 'ok' });
      const dto = { currentPassword: 'a', newPassword: 'b' };

      await controller.updatePassword(user as AuthUser, dto);

      expect(authService.updatePassword).toHaveBeenCalledWith('u1', dto);
    });
  });
});
