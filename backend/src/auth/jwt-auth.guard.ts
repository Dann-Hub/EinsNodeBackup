import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    // Check if the @Public() decorator was used on the method or controller
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ]);

    // If it's a public route, bypass the JWT check entirely
    if (isPublic) {
      return true;
    }

    // Otherwise, execute the standard Passport JWT validation
    return super.canActivate(context);
  }
}
