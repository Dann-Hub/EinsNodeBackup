import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';

import { AcademicYearsService } from './academic-years.service';
import { CreateAcademicYearDto } from './dto/create-academic-year.dto';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway'; // <-- 1. Import Gateway

@Controller('academic-years')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AcademicYearsController {
  constructor(
    private readonly academicYearsService: AcademicYearsService,
    private readonly dashboardGateway: DashboardGateway, // <-- 2. Inject Gateway
  ) {}

  @Post()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async create(@Body() dto: CreateAcademicYearDto) {
    const academicYear = await this.academicYearsService.create(dto);

    // ⚡ REAL-TIME TRIGGERS ⚡
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return academicYear;
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  findAll() {
    return this.academicYearsService.findAll();
  }

  @Get('active')
  // Explicitly allowing all authenticated roles to view the active academic year
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MEMBER, UserRole.PATRON)
  getActive() {
    return this.academicYearsService.getActive();
  }

  @Patch(':id/activate')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async activate(@Param('id') id: string) {
    const activatedYear = await this.academicYearsService.activate(id);

    // ⚡ REAL-TIME TRIGGERS ⚡
    // A massive state change: Tells all active clients to recognize the new academic year
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return activatedYear;
  }
}
