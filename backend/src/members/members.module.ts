import { Module } from '@nestjs/common';
import { MembersService } from './members.service';
import { MembersController } from './members.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { DashboardModule } from '../dashboard/dashboard.module';

@Module({
  imports: [PrismaModule, AuditLogsModule, DashboardModule],
  controllers: [MembersController],
  providers: [MembersService],
  exports: [MembersService], // <-- This MUST be its own array
})
export class MembersModule {}
