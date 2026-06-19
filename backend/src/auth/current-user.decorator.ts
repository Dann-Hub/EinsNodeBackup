import { createParamDecorator, ExecutionContext } from '@nestjs/common';

import type { AuthUser } from './interfaces/auth-user.interface';

export const CurrentUser = createParamDecorator(
  (data: keyof AuthUser | undefined, ctx: ExecutionContext) => {
    // FIX: We tell TypeScript that the Request object will contain an optional 'user' property of type AuthUser.
    // This eliminates the 'any' return type, satisfying ESLint.
    const request = ctx.switchToHttp().getRequest<{ user?: AuthUser }>();

    // Now TypeScript knows exactly what request.user is, so no 'as' casting is needed!
    const user = request.user;

    // Safety check: If used on a route without JwtAuthGuard, user will be undefined
    if (!user) {
      return null;
    }

    // If a specific property is requested (e.g., @CurrentUser('id')), return just that.
    // Otherwise, return the entire user object.
    return data ? user[data] : user;
  },
);
