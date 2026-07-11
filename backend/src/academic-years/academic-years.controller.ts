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

@Controller('academic-years')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AcademicYearsController {
  constructor(private readonly academicYearsService: AcademicYearsService) {}

  // Admin-only forever: the academic-year lifecycle is never grantable.
  @Post()
  @Roles(UserRole.ADMIN)
  async create(@Body() dto: CreateAcademicYearDto) {
    const academicYear = await this.academicYearsService.create(dto);

    return academicYear;
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.PATRON)
  findAll() {
    return this.academicYearsService.findAll();
  }

  // Any authenticated caller may view the active academic year
  @Get('active')
  getActive() {
    return this.academicYearsService.getActive();
  }

  // Activation only switches the year (bills/dues follow it). It NEVER
  // ends executive terms — that's the explicit POST /executives/end-current-terms
  // handover action, always a deliberate human decision.
  @Patch(':id/activate')
  @Roles(UserRole.ADMIN)
  async activate(@Param('id') id: string) {
    const activatedYear = await this.academicYearsService.activate(id);

    // A massive state change: Tells all active clients to recognize the new academic year

    return activatedYear;
  }
}
