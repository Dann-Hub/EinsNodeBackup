import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Query,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ExecutivesService } from './executives.service';
import { CreateExecutiveDto } from './dto/create-executive.dto';
import { UpdateExecutiveDto } from './dto/update-executive.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway'; // <-- 1. Import Gateway

@Controller('executives')
export class ExecutivesController {
  constructor(
    private readonly executivesService: ExecutivesService,
    private readonly dashboardGateway: DashboardGateway, // <-- 2. Inject Gateway
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createExecutiveDto: CreateExecutiveDto) {
    const executive = await this.executivesService.create(createExecutiveDto);

    // ⚡ REAL-TIME TRIGGERS ⚡
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return executive;
  }

  // `?current=true` narrows to active officeholders — used by the public homepage
  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  findAll(@Query('current') current?: string) {
    return this.executivesService.findAll(current === 'true');
  }

  // --- REFACTORED: Now accepts :identifier ---
  @Public()
  @Get(':identifier')
  @HttpCode(HttpStatus.OK)
  findOne(@Param('identifier') identifier: string) {
    return this.executivesService.findOne(identifier);
  }

  @Patch(':identifier')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('identifier') identifier: string,
    @Body() updateExecutiveDto: UpdateExecutiveDto,
  ) {
    const updatedExecutive = await this.executivesService.update(
      identifier,
      updateExecutiveDto,
    );

    // ⚡ REAL-TIME TRIGGERS ⚡
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return updatedExecutive;
  }

  @Delete(':identifier')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('identifier') identifier: string) {
    await this.executivesService.remove(identifier);

    // ⚡ REAL-TIME TRIGGERS ⚡
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();
  }
}
