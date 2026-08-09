import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { Can } from '../auth/can.decorator';
import { Public } from '../auth/public.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

// Split rights: announcements.create covers drafting and editing content,
// announcements.publish covers making things public (the published flag) and
// deleting. The service enforces the flag-level rules using the permissions
// PermissionsGuard attaches to request.user.
@Controller('announcements')
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Post()
  @Can('announcements.create')
  async create(
    @Body() createAnnouncementDto: CreateAnnouncementDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    const announcement = await this.announcementsService.create(
      createAnnouncementDto,
      user,
      req,
    );

    return announcement;
  }

  // Includes unpublished drafts — anyone who can draft or publish may list them
  @Get()
  @Can('announcements.create', 'announcements.publish')
  findAll() {
    return this.announcementsService.findAll();
  }

  // PUBLIC: used by the homepage and anyone else — only published announcements are exposed
  @Public()
  @Get('published')
  getPublished() {
    return this.announcementsService.getPublished();
  }

  // Fetch a single announcement by id, including unpublished drafts — so it's
  // gated like the list route rather than left open to any logged-in member.
  // The public homepage reads drafts-excluded data from GET /published.
  @Get(':id')
  @Can('announcements.create', 'announcements.publish')
  findOne(@Param('id') id: string) {
    return this.announcementsService.findOne(id);
  }

  @Patch(':id')
  @Can('announcements.create', 'announcements.publish')
  async update(
    @Param('id') id: string,
    @Body() updateAnnouncementDto: UpdateAnnouncementDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    const updated = await this.announcementsService.update(
      id,
      updateAnnouncementDto,
      user,
      req,
    );

    return updated;
  }

  @Delete(':id')
  @Can('announcements.publish')
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    const removed = await this.announcementsService.remove(id, user, req);

    return removed;
  }
}
