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
import { PERMISSIONS } from '../auth/permissions';
import { PositionsService } from './positions.service';
import { CreatePositionDto } from './dto/create-position.dto';
import { UpdatePositionDto } from './dto/update-position.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import type { AuthRequest } from '../users/users.controller'; // <-- 2. Imported AuthRequest type

@Controller('positions')
export class PositionsController {
  constructor(private readonly positionsService: PositionsService) {}

  // Editing what a position IS (including its permissions) is admin-only
  // forever — patrons assign people to positions but can't change the rights
  // a position carries.
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreatePositionDto,
    @Request() req: AuthRequest, // <-- 3. Extracted req
  ) {
    const position = await this.positionsService.create(dto, req.user);

    return position;
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  findAll() {
    return this.positionsService.findAll();
  }

  // The grantable permission catalog, so the admin UI can offer the real
  // names instead of letting someone type one the DTO's @IsIn will reject.
  // Must stay above @Get(':identifier') or that route swallows it.
  @Get('permissions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  listPermissions() {
    return { permissions: [...PERMISSIONS] };
  }

  @Get(':identifier')
  @HttpCode(HttpStatus.OK)
  findOne(@Param('identifier') identifier: string) {
    return this.positionsService.findOne(identifier);
  }

  @Patch(':identifier')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('identifier') identifier: string,
    @Body() dto: UpdatePositionDto,
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    const updatedPosition = await this.positionsService.update(
      identifier,
      dto,
      req.user,
    );

    return updatedPosition;
  }

  @Delete(':identifier')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('identifier') identifier: string,
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    await this.positionsService.remove(identifier, req.user);
  }
}
