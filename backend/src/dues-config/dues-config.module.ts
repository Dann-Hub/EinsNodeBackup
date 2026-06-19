import { Module } from '@nestjs/common';
import { DuesConfigService } from './dues-config.service';
import { DuesConfigController } from './dues-config.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [DuesConfigService],
  controllers: [DuesConfigController],
})
export class DuesConfigModule {}
