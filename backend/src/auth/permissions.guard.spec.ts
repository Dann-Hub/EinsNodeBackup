import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { PermissionsGuard } from './permissions.guard';
import { PermissionsService } from './permissions.service';
import type { AuthUser } from './interfaces/auth-user.interface';

describe('PermissionsGuard', () => {
  let guard: PermissionsGuard;
  let reflector: { getAllAndOverride: jest.Mock };
  let permissionsService: { getEffectiveAccess: jest.Mock };
  let request: { user?: AuthUser };

  const context = () =>
    ({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({ getRequest: () => request }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn() };
    permissionsService = { getEffectiveAccess: jest.fn() };
    guard = new PermissionsGuard(
      reflector as unknown as Reflector,
      permissionsService as unknown as PermissionsService,
    );
    request = {};
  });

  it('allows routes without @Can metadata', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);

    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(permissionsService.getEffectiveAccess).not.toHaveBeenCalled();
  });

  it('denies when there is no authenticated user', async () => {
    reflector.getAllAndOverride.mockReturnValue(['payments.view']);

    await expect(guard.canActivate(context())).resolves.toBe(false);
  });

  it('allows when the resolved permissions include a required one', async () => {
    reflector.getAllAndOverride.mockReturnValue(['payments.view']);
    request.user = { id: 'u1', email: 'x@y.z', role: UserRole.MEMBER };
    permissionsService.getEffectiveAccess.mockResolvedValue({
      permissions: ['payments.view'],
      positions: ['Treasurer'],
    });

    await expect(guard.canActivate(context())).resolves.toBe(true);
  });

  it('denies a member whose current terms do not grant the permission', async () => {
    reflector.getAllAndOverride.mockReturnValue(['bills.manage']);
    request.user = { id: 'u1', email: 'x@y.z', role: UserRole.MEMBER };
    permissionsService.getEffectiveAccess.mockResolvedValue({
      permissions: ['payments.record'],
      positions: ['Treasurer'],
    });

    await expect(guard.canActivate(context())).resolves.toBe(false);
  });

  it('treats multiple @Can permissions as ANY-of', async () => {
    reflector.getAllAndOverride.mockReturnValue([
      'announcements.create',
      'announcements.publish',
    ]);
    request.user = { id: 'u1', email: 'x@y.z', role: UserRole.MEMBER };
    permissionsService.getEffectiveAccess.mockResolvedValue({
      permissions: ['announcements.create'],
      positions: ['Women Commissioner'],
    });

    await expect(guard.canActivate(context())).resolves.toBe(true);
  });

  it('attaches resolved permissions and positions to request.user for downstream use', async () => {
    reflector.getAllAndOverride.mockReturnValue(['events.manage']);
    request.user = { id: 'u1', email: 'x@y.z', role: UserRole.MEMBER };
    permissionsService.getEffectiveAccess.mockResolvedValue({
      permissions: ['events.manage'],
      positions: ['Organizer'],
    });

    await guard.canActivate(context());

    expect(request.user.permissions).toEqual(['events.manage']);
    expect(request.user.positions).toEqual(['Organizer']);
  });
});
