import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { DashboardModule } from '../dashboard/dashboard.module';

@Module({
  imports: [PrismaModule, AuditLogsModule, DashboardModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService], // Exported so other modules (like Auth) can reference it if needed
})
export class UsersModule {}
