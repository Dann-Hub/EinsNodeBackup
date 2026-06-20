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

  // --- REFACTORED: Now accepts :identifier ---
  @Get(':identifier')
  findOne(@Param('identifier') identifier: string) {
    return this.executivesService.findOne(identifier);
  }

  @Patch(':identifier')
  update(
    @Param('identifier') identifier: string,
    @Body() updateExecutiveDto: UpdateExecutiveDto,
  ) {
    return this.executivesService.update(identifier, updateExecutiveDto);
  }

  @Delete(':identifier')
  remove(@Param('identifier') identifier: string) {
    return this.executivesService.remove(identifier);
  }
}
