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
import { PositionsService } from './positions.service';
import { CreatePositionDto } from './dto/create-position.dto';
import { UpdatePositionDto } from './dto/update-position.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import type { AuthRequest } from '../users/users.controller'; // <-- 2. Imported AuthRequest type

@Controller('positions')
export class PositionsController {
  constructor(
    private readonly positionsService: PositionsService,
    private readonly dashboardGateway: DashboardGateway,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreatePositionDto,
    @Request() req: AuthRequest, // <-- 3. Extracted req
  ) {
    const position = await this.positionsService.create(dto, req.user);

    // ⚡ REAL-TIME TRIGGERS ⚡
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return position;
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  findAll() {
    return this.positionsService.findAll();
  }

  @Get(':title')
  @HttpCode(HttpStatus.OK)
  findOne(@Param('title') title: string) {
    return this.positionsService.findOne(title);
  }

  @Patch(':title')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('title') title: string,
    @Body() dto: UpdatePositionDto,
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    const updatedPosition = await this.positionsService.update(
      title,
      dto,
      req.user,
    );

    // ⚡ REAL-TIME TRIGGERS ⚡
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return updatedPosition;
  }

  @Delete(':title')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('title') title: string,
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    await this.positionsService.remove(title, req.user);

    // ⚡ REAL-TIME TRIGGERS ⚡
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();
  }
}
