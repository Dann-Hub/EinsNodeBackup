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
  ParseUUIDPipe,
} from '@nestjs/common';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway';

@Controller('events')
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly dashboardGateway: DashboardGateway, // <-- 2. Inject Gateway
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateEventDto) {
    const event = await this.eventsService.create(dto);

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return event;
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  findAll() {
    return this.eventsService.findAll();
  }

  @Get('upcoming')
  @HttpCode(HttpStatus.OK)
  getUpcoming() {
    return this.eventsService.getUpcoming();
  }

  @Get('past')
  @HttpCode(HttpStatus.OK)
  getPast() {
    return this.eventsService.getPast();
  }

  // Note: Only Admins can see event statistics
  @Get('stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  getStats() {
    return this.eventsService.getStats();
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.eventsService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEventDto,
  ) {
    const updated = await this.eventsService.update(id, dto);

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return updated;
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const removed = await this.eventsService.remove(id);

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return removed;
  }
}
