import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ProgrammesService } from './programmes.service';
import { CreateProgrammeDto } from './dto/create-programme.dto';
import { UpdateProgrammeDto } from './dto/update-programme.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import type { AuthRequest } from '../users/users.controller';

@Controller('programmes')
export class ProgrammesController {
  constructor(private readonly programmes: ProgrammesService) {}

  /**
   * The picklist. @Public because /register is reachable without a session and
   * has to populate its programme dropdown before anyone has an account.
   *
   * Only active programmes are exposed here; `?includeInactive=true` is for
   * the admin editor and requires a session, so a retired programme never
   * leaks onto the public form. OptionalJwtAuthGuard is what makes that check
   * possible — @Public() alone skips the strategy, leaving req.user unset even
   * for an admin, so every caller would look anonymous.
   */
  @Get()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  findAll(
    @Query('includeInactive') includeInactive: string | undefined,
    @Request() req: AuthRequest,
  ) {
    const wantsInactive = includeInactive === 'true';
    const isAdmin = req.user?.role === UserRole.ADMIN;
    return this.programmes.findAll(wantsInactive && isAdmin);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateProgrammeDto, @Request() req: AuthRequest) {
    return this.programmes.create(dto, req.user);
  }

  /**
   * Bulk replace, for the editor's single "Save" over a reordered table.
   * PUT on the collection: the body is the complete new list, and anything
   * absent from it is removed.
   */
  @Put()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  replaceAll(
    @Body(new ValidationPipe({ whitelist: true, transform: true }))
    body: { programmes: CreateProgrammeDto[] },
    @Request() req: AuthRequest,
  ) {
    return this.programmes.replaceAll(body.programmes ?? [], req.user);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProgrammeDto,
    @Request() req: AuthRequest,
  ) {
    return this.programmes.update(id, dto, req.user);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string, @Request() req: AuthRequest) {
    await this.programmes.remove(id, req.user);
  }
}
