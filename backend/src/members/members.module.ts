import { Module } from '@nestjs/common';
import { MembersService } from './members.service';
import { MembersController } from './members.controller';
// Import your other modules like Prisma/AuditLogs if they aren't globally scoped
import { PrismaModule } from '../prisma/prisma.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';

@Module({
  imports: [PrismaModule, AuditLogsModule],
  controllers: [MembersController],
  providers: [MembersService],
  exports: [MembersService], // <-- This MUST be its own array
})
export class MembersModule {}
