import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { ExecutivesService } from './executives.service';
import { CreateExecutiveDto } from './dto/create-executive.dto';
import { UpdateExecutiveDto } from './dto/update-executive.dto';

@Controller('executives')
export class ExecutivesController {
  constructor(private readonly executivesService: ExecutivesService) {}

  @Post()
  create(@Body() createExecutiveDto: CreateExecutiveDto) {
    return this.executivesService.create(createExecutiveDto);
  }

  @Get()
  findAll() {
    return this.executivesService.findAll();
  }

  @Get('current')
  findCurrent() {
    return this.executivesService.findCurrent();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.executivesService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateExecutiveDto) {
    return this.executivesService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.executivesService.remove(id);
  }
}
