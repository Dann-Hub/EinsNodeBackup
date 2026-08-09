import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { Request } from 'express';
import { OpportunitiesService } from './opportunities.service';
import { CreateOpportunityDto } from './dto/create-opportunity.dto';
import { UpdateOpportunityDto } from './dto/update-opportunity.dto';
import { Can } from '../auth/can.decorator';
import { Public } from '../auth/public.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

@Controller('opportunities')
export class OpportunitiesController {
  constructor(private readonly opportunitiesService: OpportunitiesService) {}

  @Post()
  @Can('opportunities.manage')
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: CreateOpportunityDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.opportunitiesService.create(dto, user, req);
  }

  // Includes unpublished entries — admin/management surface
  @Get()
  @Can('opportunities.manage')
  findAll() {
    return this.opportunitiesService.findAll();
  }

  // PUBLIC: the homepage and /opportunities page
  @Public()
  @Get('published')
  getPublished() {
    return this.opportunitiesService.getPublished();
  }

  @Get(':id')
  @Can('opportunities.manage')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.opportunitiesService.findOne(id);
  }

  @Patch(':id')
  @Can('opportunities.manage')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOpportunityDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.opportunitiesService.update(id, dto, user, req);
  }

  @Delete(':id')
  @Can('opportunities.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.opportunitiesService.remove(id, user, req);
  }
}
