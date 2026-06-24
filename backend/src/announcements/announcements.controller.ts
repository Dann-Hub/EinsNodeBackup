import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway';

@Controller('announcements')
export class AnnouncementsController {
  constructor(
    private readonly announcementsService: AnnouncementsService,
    private readonly dashboardGateway: DashboardGateway, // <-- 2. Inject Gateway
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async create(@Body() createAnnouncementDto: CreateAnnouncementDto) {
    const announcement = await this.announcementsService.create(
      createAnnouncementDto,
    );

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate(); // Tells all members a new announcement is out

    return announcement;
  }

  // ADMIN ONLY: Can see all announcements, including unpublished drafts
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  findAll() {
    return this.announcementsService.findAll();
  }

  // ALL USERS: Can see only published announcements
  @Get('published')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MEMBER, UserRole.PATRON)
  getPublished() {
    return this.announcementsService.getPublished();
  }

  // ALL USERS: Can read a specific announcement
  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MEMBER, UserRole.PATRON)
  findOne(@Param('id') id: string) {
    return this.announcementsService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async update(
    @Param('id') id: string,
    @Body() updateAnnouncementDto: UpdateAnnouncementDto,
  ) {
    const updated = await this.announcementsService.update(
      id,
      updateAnnouncementDto,
    );

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return updated;
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async remove(@Param('id') id: string) {
    const removed = await this.announcementsService.remove(id);

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return removed;
  }
}
