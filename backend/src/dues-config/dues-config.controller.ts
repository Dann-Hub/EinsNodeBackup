import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';

import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { DuesConfigService } from './dues-config.service';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('dues-config')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class DuesConfigController {
  constructor(private readonly duesConfigService: DuesConfigService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateDuesConfigDto) {
    return this.duesConfigService.create(dto);
  }

  @Get('active')
  @HttpCode(HttpStatus.OK)
  getActiveConfig() {
    return this.duesConfigService.getActiveConfig();
  }
}
