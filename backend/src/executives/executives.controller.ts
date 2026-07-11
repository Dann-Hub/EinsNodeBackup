import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Query,
  Delete,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import { ExecutivesService } from './executives.service';
import { CreateExecutiveDto } from './dto/create-executive.dto';
import { UpdateExecutiveDto } from './dto/update-executive.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

// Appointing/removing executives is the patron's job (staff advisor), with
// admin as the superset — never a position permission, so a sitting executive
// can't appoint anyone.
@Controller('executives')
export class ExecutivesController {
  constructor(private readonly executivesService: ExecutivesService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.PATRON)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() createExecutiveDto: CreateExecutiveDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    const executive = await this.executivesService.create(
      createExecutiveDto,
      user,
      req,
    );

    return executive;
  }

  // Handover action: explicitly ends every current term in one shot. Kept
  // separate from academic-year activation on purpose — ending terms must
  // always be a deliberate human decision.
  @Post('end-current-terms')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.PATRON)
  @HttpCode(HttpStatus.OK)
  endAllCurrentTerms(@CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.executivesService.endAllCurrentTerms(user, req);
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
  @Roles(UserRole.ADMIN, UserRole.PATRON)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('identifier') identifier: string,
    @Body() updateExecutiveDto: UpdateExecutiveDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    const updatedExecutive = await this.executivesService.update(
      identifier,
      updateExecutiveDto,
      user,
      req,
    );

    return updatedExecutive;
  }

  @Delete(':identifier')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.PATRON)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('identifier') identifier: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    await this.executivesService.remove(identifier, user, req);
  }
}
