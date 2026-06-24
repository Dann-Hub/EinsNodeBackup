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
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { DuesConfigService } from './dues-config.service';
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { UpdateDuesConfigDto } from './dto/update-dues-config.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway'; // <-- 1. Import Gateway

@Controller('dues-config')
@UseGuards(JwtAuthGuard, RolesGuard) // Secures all routes in this controller
export class DuesConfigController {
  constructor(
    private readonly duesConfigService: DuesConfigService,
    private readonly dashboardGateway: DashboardGateway, // <-- 2. Inject Gateway
  ) {}

  @Post()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createDuesConfigDto: CreateDuesConfigDto) {
    const config = await this.duesConfigService.create(createDuesConfigDto);

    // ⚡ REAL-TIME TRIGGERS ⚡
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

  // --- ADD THE ACTIVE ROUTE HERE (MUST BE BEFORE :year) ---
  @Get('active')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MEMBER) // Members need this to see what they owe!
  @HttpCode(HttpStatus.OK)
  getActive() {
    return this.duesConfigService.getActive();
  }

  // Expects the year string (e.g., "2025%2F2026")
  @Get(':year')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  findOne(@Param('year') year: string) {
    return this.duesConfigService.findByYear(year);
  }

  @Patch(':year/activate')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async setActiveYear(@Param('year') year: string) {
    const result = await this.duesConfigService.setActiveYear(year);

    // ⚡ REAL-TIME TRIGGERS ⚡
    // A massive state change: Tells all active clients to pull the new year's financials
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
  ) {
    const updatedConfig = await this.duesConfigService.update(
      year,
      updateDuesConfigDto,
    );

    // ⚡ REAL-TIME TRIGGERS ⚡
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return updatedConfig;
  }

  @Delete(':year')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('year') year: string) {
    await this.duesConfigService.remove(year);

    // ⚡ REAL-TIME TRIGGERS ⚡
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();
  }
}
