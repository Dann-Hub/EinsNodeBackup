import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Patch,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { Request as ExpressRequest } from 'express';
import { UserRole } from '@prisma/client';
import { UsersService, SafeUser } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway';

export interface AuthRequest extends ExpressRequest {
  user: {
    id: string;
    email: string;
    userName?: string;
    role?: string;
  };
}

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class UsersController {
  private readonly logger = new Logger(UsersController.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly dashboardGateway: DashboardGateway,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<SafeUser[]> {
    return this.usersService.findAll(Number(page), Number(limit));
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string): Promise<SafeUser> {
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @Request() req: AuthRequest,
  ): Promise<SafeUser> {
    this.logger.log(`User ${id} update requested by ${req.user.id}`);

    // FIX: Pass 'req' as the 4th argument to match the service's signature
    const updatedUser = await this.usersService.update(id, dto, req.user, req);

    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitUserUpdate(id);

    return updatedUser;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id') id: string,
    @Request() req: AuthRequest,
  ): Promise<void> {
    this.logger.log(`User ${id} deletion requested by ${req.user.id}`);

    // FIX: Pass 'req' as the 3rd argument to match the service's signature
    await this.usersService.remove(id, req.user, req);

    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitUserUpdate(id);
  }
}
