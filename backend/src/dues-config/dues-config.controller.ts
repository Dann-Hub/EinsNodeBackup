import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
  Request,
  Query, // <-- 1. Imported Request
} from '@nestjs/common';
import { DuesConfigService } from './dues-config.service';
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { UpdateDuesConfigDto } from './dto/update-dues-config.dto';
import { Can } from '../auth/can.decorator';
import { Public } from '../auth/public.decorator';
import type { AuthRequest } from '../users/users.controller';
import { BillType } from '@prisma/client';
import { AssignSelectiveBillDto } from './dto/assign-selective-bill.dto';

@Controller('dues-config')
export class DuesConfigController {
  constructor(private readonly duesConfigService: DuesConfigService) {}

  @Post()
  @Can('bills.manage')
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() createDuesConfigDto: CreateDuesConfigDto,
    @Request() req: AuthRequest, // <-- 3. Extracted req
  ) {
    const config = await this.duesConfigService.create(
      createDuesConfigDto,
      req.user,
    );

    return config;
  }

  // PUBLIC: the anonymous /pay page fetches active dues pricing from here
  // (GET /dues-config?isActive=true) before a payer has any session.
  @Public()
  @Get()
  async findAll(
    @Query('search') search?: string,
    @Query('year') year?: string,
    @Query('isActive') isActive?: string,
    @Query('type') type?: BillType,
  ) {
    return this.duesConfigService.findAll({
      search,
      year,
      type,
      isActive:
        isActive === 'true' ? true : isActive === 'false' ? false : undefined,
    });
  }

  // Any authenticated caller (member portal needs the active bill list)
  @Get('active')
  @HttpCode(HttpStatus.OK)
  getActive() {
    return this.duesConfigService.getActive();
  }

  @Get(':year')
  @Can('bills.manage')
  @HttpCode(HttpStatus.OK)
  findOne(@Param('year') year: string) {
    return this.duesConfigService.findByYear(year);
  }

  @Patch(':year/:itemName') // Identifies a specific config via composite keys
  @Can('bills.manage')
  async update(
    @Param('year') year: string,
    @Param('itemName') itemName: string,
    @Body() updateDuesConfigDto: UpdateDuesConfigDto,
    @Request() req: AuthRequest,
  ) {
    const updatedConfig = await this.duesConfigService.update(
      year,
      itemName,
      updateDuesConfigDto,
      req.user,
    );

    return updatedConfig;
  }

  @Delete(':year/:itemName')
  @Can('bills.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('year') year: string,
    @Param('itemName') itemName: string,
    @Request() req: AuthRequest,
  ) {
    await this.duesConfigService.remove(year, itemName, req.user);
  }

  @Post(':id/assign')
  @Can('bills.manage')
  @HttpCode(HttpStatus.CREATED)
  async assignSelective(
    @Param('id') id: string, // ID of the existing DuesConfig
    @Body() dto: AssignSelectiveBillDto,
    @Request() req: AuthRequest,
  ) {
    return this.duesConfigService.assignSelectiveBill(
      id,
      dto.memberIds,
      req.user,
    );
  }

  // Assignment has to be reversible — without this a mis-assignment could only
  // be undone by deleting the whole bill (which cascades) or by hand in SQL.
  @Post(':id/unassign')
  @Can('bills.manage')
  @HttpCode(HttpStatus.OK)
  async unassignSelective(
    @Param('id') id: string,
    @Body() dto: AssignSelectiveBillDto,
    @Request() req: AuthRequest,
  ) {
    return this.duesConfigService.unassignSelectiveBill(
      id,
      dto.memberIds,
      req.user,
    );
  }
}
