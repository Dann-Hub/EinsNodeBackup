import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { CAN_KEY } from './can.decorator';
import { PermissionsService } from './permissions.service';
import type { Permission } from './permissions';
import type { AuthUser } from './interfaces/auth-user.interface';

/**
 * Enforces @Can(...) metadata. Runs after JwtAuthGuard (needs request.user)
 * and alongside RolesGuard (which still handles the role-gated, admin-only
 * surface). ANY listed permission grants access.
 *
 * Side effect: attaches the resolved `permissions` and `positions` to
 * request.user so services (ownership checks, publish rules) and audit
 * logging can reuse the resolution without a second DB round-trip.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissionsService: PermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<Permission[]>(CAN_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;

    if (!user) {
      return false;
    }

    const access = await this.permissionsService.getEffectiveAccess(user);
    user.permissions = access.permissions;
    user.positions = access.positions;

    return required.some((permission) =>
      access.permissions.includes(permission),
    );
  }
}
