import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { DuesConfigService } from './dues-config.service';
import { CreateDuesConfigDto } from './dto/create-dues-config.dto';
import { UpdateDuesConfigDto } from './dto/update-dues-config.dto';

@Controller('dues-config')
export class DuesConfigController {
  constructor(private readonly duesConfigService: DuesConfigService) {}

  @Post()
  create(@Body() createDuesConfigDto: CreateDuesConfigDto) {
    return this.duesConfigService.create(createDuesConfigDto);
  }

  @Get()
  findAll() {
    return this.duesConfigService.findAll();
  }

  // --- ADD THE ACTIVE ROUTE HERE (MUST BE BEFORE :year) ---
  @Get('active')
  getActive() {
    return this.duesConfigService.getActive();
  }

  // Expects the year string (e.g., "2025%2F2026")
  @Get(':year')
  findOne(@Param('year') year: string) {
    return this.duesConfigService.findByYear(year);
  }
  @Patch(':year/activate')
  setActiveYear(@Param('year') year: string) {
    return this.duesConfigService.setActiveYear(year);
  }

  @Patch(':year')
  update(
    @Param('year') year: string,
    @Body() updateDuesConfigDto: UpdateDuesConfigDto,
  ) {
    return this.duesConfigService.update(year, updateDuesConfigDto);
  }

  @Delete(':year')
  remove(@Param('year') year: string) {
    return this.duesConfigService.remove(year);
  }
}
