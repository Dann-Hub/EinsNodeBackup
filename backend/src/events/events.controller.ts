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
  Request, // <-- 1. Imported Request
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { imageUploadOptions } from '../storage/image-upload.options';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import type { AuthRequest } from '../users/users.controller'; // <-- 2. Imported AuthRequest type

@Controller('events')
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly dashboardGateway: DashboardGateway,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateEventDto,
    @Request() req: AuthRequest, // <-- 3. Extracted req
  ) {
    const event = await this.eventsService.create(dto, req.user);

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return event;
  }

  // PUBLIC: event listings are shown on the marketing homepage
  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  findAll() {
    return this.eventsService.findAll();
  }

  @Public()
  @Get('upcoming')
  @HttpCode(HttpStatus.OK)
  getUpcoming() {
    return this.eventsService.getUpcoming();
  }

  @Public()
  @Get('past')
  @HttpCode(HttpStatus.OK)
  getPast() {
    return this.eventsService.getPast();
  }

  @Get('stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  getStats() {
    return this.eventsService.getStats();
  }

  @Public()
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
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    const updated = await this.eventsService.update(id, dto, req.user);

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return updated;
  }

  @Post(':id/thumbnail')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('thumbnail', imageUploadOptions))
  @HttpCode(HttpStatus.OK)
  async uploadThumbnail(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: AuthRequest,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    const updated = await this.eventsService.uploadThumbnail(
      id,
      file,
      req.user,
    );

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return updated;
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    const removed = await this.eventsService.remove(id, req.user);

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return removed;
  }
}
