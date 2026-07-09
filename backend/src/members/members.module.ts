import { Module } from '@nestjs/common';
import { MembersService } from './members.service';
import { MembersController } from './members.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { DashboardModule } from '../dashboard/dashboard.module';

@Module({
  imports: [PrismaModule, StorageModule, AuditLogsModule, DashboardModule],
  controllers: [MembersController],
  providers: [MembersService],
  exports: [MembersService], // <-- This MUST be its own array
})
export class MembersModule {}
