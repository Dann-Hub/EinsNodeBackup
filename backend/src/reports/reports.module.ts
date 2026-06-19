import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module'; // Added for traceability

@Module({
  imports: [PrismaModule, AuditLogsModule], // Included for audit tracking
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
