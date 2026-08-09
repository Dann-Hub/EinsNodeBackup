import { Module } from '@nestjs/common';
import { HomeController } from './home.controller';
import { HomeService } from './home.service';
import { PrismaModule } from '../prisma/prisma.module';
import { SettingsModule } from '../settings/settings.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [PrismaModule, SettingsModule, StorageModule],
  controllers: [HomeController],
  providers: [HomeService],
})
export class HomeModule {}
