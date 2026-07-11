import { Global, Module } from '@nestjs/common';
import { PermissionsService } from './permissions.service';

// Global for the same reason PrismaModule is: the resolver is needed by the
// guard plus several feature services (ownership checks, /auth/me), and
// re-importing it everywhere would just be noise.
@Global()
@Module({
  providers: [PermissionsService],
  exports: [PermissionsService],
})
export class PermissionsModule {}
