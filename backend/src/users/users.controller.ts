import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { User, UserRole } from '@prisma/client';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN) // Restricted to Super Admins for security
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly dashboardGateway: DashboardGateway, // <-- 2. Inject Gateway
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<User[]> {
    return this.usersService.findAll(Number(page), Number(limit));
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string): Promise<User> {
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
  ): Promise<User> {
    const updatedUser = await this.usersService.update(id, dto);

    // ⚡ REAL-TIME TRIGGERS ⚡
    // Update admin stats and force the affected user's UI to react to the change
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitUserUpdate(id);

    return updatedUser;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string): Promise<void> {
    await this.usersService.remove(id);

    // ⚡ REAL-TIME TRIGGERS ⚡
    // Update admin stats and alert the affected user's UI that their account is gone
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitUserUpdate(id);
  }
}
