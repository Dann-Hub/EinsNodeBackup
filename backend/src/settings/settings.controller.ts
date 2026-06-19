import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
// Corrected import: Use SystemSetting instead of Setting
import { UserRole, SystemSetting } from '@prisma/client';

import { SettingsService } from './settings.service';
import { UpdateSettingDto } from './dto/update-setting.dto';
import { Roles } from '../auth/roles.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';

@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async getAll(): Promise<SystemSetting[]> {
    return this.settingsService.getAll();
  }

  @Get(':key')
  @HttpCode(HttpStatus.OK)
  async getOne(@Param('key') key: string): Promise<SystemSetting> {
    return this.settingsService.get(key);
  }

  @Put()
  @HttpCode(HttpStatus.OK)
  async update(@Body() dto: UpdateSettingDto): Promise<SystemSetting> {
    return this.settingsService.update(dto);
  }
}
