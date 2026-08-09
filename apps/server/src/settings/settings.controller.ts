import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  UseGuards,
  HttpCode,
  HttpStatus,
  Request, // <-- 1. Imported Request
} from '@nestjs/common';
import { UserRole, SystemSetting } from '@prisma/client';

import { SettingsService } from './settings.service';
import { UpdateSettingDto } from './dto/update-setting.dto';
import { Roles } from '../auth/roles.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthRequest } from '../users/users.controller'; // <-- 2. Imported AuthRequest type

// Admin-only forever: system settings are never grantable to a position.
@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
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
  async update(
    @Body() dto: UpdateSettingDto,
    @Request() req: AuthRequest, // <-- 3. Extracted req
  ): Promise<SystemSetting> {
    // 4. Passed req.user down to the service
    return this.settingsService.update(dto, req.user);
  }
}
