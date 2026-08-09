import { Module } from '@nestjs/common';
import { SpotlightsController } from './spotlights.controller';
import { SpotlightsService } from './spotlights.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';

@Module({
  imports: [PrismaModule, AuditLogsModule],
  controllers: [SpotlightsController],
  providers: [SpotlightsService],
})
export class SpotlightsModule {}
