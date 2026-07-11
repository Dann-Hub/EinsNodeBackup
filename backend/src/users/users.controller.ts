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
import { UsersService, SafeUser, UserListResult } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserQueryDto } from './dto/user-query.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

export interface AuthRequest extends ExpressRequest {
  user: {
    id: string;
    email: string;
    userName?: string;
    role?: string;
  };
}

// Admin-only forever: account/role management is never grantable to a
// position permission.
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class UsersController {
  private readonly logger = new Logger(UsersController.name);

  constructor(private readonly usersService: UsersService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(@Query() query: UserQueryDto): Promise<UserListResult> {
    return this.usersService.findAll(query);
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
  }
}
