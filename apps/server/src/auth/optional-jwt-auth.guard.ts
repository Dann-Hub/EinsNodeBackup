import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Runs the JWT strategy when a token is present so `request.user` gets
 * populated, but never rejects the request when the token is missing or
 * invalid — for routes that stay reachable without a login but should
 * still recognize an authenticated caller when there is one.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = unknown>(_err: unknown, user: TUser): TUser {
    return user;
  }
}
