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
  Request,
  Query, // <-- 1. Imported Request
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { DuesConfigService } from './dues-config.service';
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { UpdateDuesConfigDto } from './dto/update-dues-config.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import type { AuthRequest } from '../users/users.controller'; // <-- 2. Imported AuthRequest type

@Controller('dues-config')
export class DuesConfigController {
  constructor(
    private readonly duesConfigService: DuesConfigService,
    private readonly dashboardGateway: DashboardGateway,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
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

  // PUBLIC: the anonymous /pay page fetches active dues pricing from here
  // (GET /dues-config?isActive=true) before a payer has any session.
  @Public()
  @Get()
  async findAll(
    @Query('search') search?: string,
    @Query('year') year?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.duesConfigService.findAll({
      search,
      year,
      isActive:
        isActive === 'true' ? true : isActive === 'false' ? false : undefined,
    });
  }

  @Get('active')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MEMBER)
  @HttpCode(HttpStatus.OK)
  getActive() {
    return this.duesConfigService.getActive();
  }

  @Get(':year')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  findOne(@Param('year') year: string) {
    return this.duesConfigService.findByYear(year);
  }

  @Patch(':year/:itemName') // Identifies a specific config via composite keys
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async update(
    @Param('year') year: string,
    @Param('itemName') itemName: string,
    @Body() updateDuesConfigDto: UpdateDuesConfigDto,
    @Request() req: AuthRequest,
  ) {
    const updatedConfig = await this.duesConfigService.update(
      year,
      itemName,
      updateDuesConfigDto,
      req.user,
    );

    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();
    return updatedConfig;
  }

  @Delete(':year/:itemName')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('year') year: string,
    @Param('itemName') itemName: string,
    @Request() req: AuthRequest,
  ) {
    await this.duesConfigService.remove(year, itemName, req.user);
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();
  }
}
