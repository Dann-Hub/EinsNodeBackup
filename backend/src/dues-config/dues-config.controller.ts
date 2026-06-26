import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
  Request, // <-- 1. Imported Request
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { DuesConfigService } from './dues-config.service';
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { UpdateDuesConfigDto } from './dto/update-dues-config.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import type { AuthRequest } from '../users/users.controller'; // <-- 2. Imported AuthRequest type

@Controller('dues-config')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DuesConfigController {
  constructor(
    private readonly duesConfigService: DuesConfigService,
    private readonly dashboardGateway: DashboardGateway,
  ) {}

  @Post()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() createDuesConfigDto: CreateDuesConfigDto,
    @Request() req: AuthRequest, // <-- 3. Extracted req
  ) {
    const config = await this.duesConfigService.create(
      createDuesConfigDto,
      req.user,
    );

    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return config;
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  findAll() {
    return this.duesConfigService.findAll();
  }

  @Get('active')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MEMBER)
  @HttpCode(HttpStatus.OK)
  getActive() {
    return this.duesConfigService.getActive();
  }

  @Get(':year')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  findOne(@Param('year') year: string) {
    return this.duesConfigService.findByYear(year);
  }

  @Patch(':year/activate')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async setActiveYear(
    @Param('year') year: string,
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    const result = await this.duesConfigService.setActiveYear(year, req.user);

    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return result;
  }

  @Patch(':year')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('year') year: string,
    @Body() updateDuesConfigDto: UpdateDuesConfigDto,
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    const updatedConfig = await this.duesConfigService.update(
      year,
      updateDuesConfigDto,
      req.user,
    );

    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return updatedConfig;
  }

  @Delete(':year')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('year') year: string,
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    await this.duesConfigService.remove(year, req.user);

    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();
  }
}
