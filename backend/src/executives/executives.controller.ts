import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Query,
  Delete,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import { ExecutivesService } from './executives.service';
import { CreateExecutiveDto } from './dto/create-executive.dto';
import { UpdateExecutiveDto } from './dto/update-executive.dto';
import { UpdateMySocialsDto } from './dto/update-my-socials.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Can } from '../auth/can.decorator';
import { Public } from '../auth/public.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

// Appointing/removing executives is the patron's job (staff advisor) with
// admin as the superset, plus any position granted `executives.appoint`
// (e.g. the President). The service blocks non-staff appointers from touching
// terms of positions that themselves grant appointment power, and the mass
// handover below stays staff-only.
@Controller('executives')
export class ExecutivesController {
  constructor(private readonly executivesService: ExecutivesService) {}

  @Post()
  @Can('executives.appoint')
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() createExecutiveDto: CreateExecutiveDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    const executive = await this.executivesService.create(
      createExecutiveDto,
      user,
      req,
    );

    return executive;
  }

  // Handover action: explicitly ends every current term in one shot. Kept
  // separate from academic-year activation on purpose — ending terms must
  // always be a deliberate human decision, and it stays staff-only even for
  // positions holding `executives.appoint`.
  @Post('end-current-terms')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.PATRON)
  @HttpCode(HttpStatus.OK)
  endAllCurrentTerms(@CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.executivesService.endAllCurrentTerms(user, req);
  }

  // `?current=true` narrows to active officeholders — used by the public
  // homepage. `?year=<academic year name>` narrows to one administration —
  // used by the public executives archive.
  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  findAll(@Query('current') current?: string, @Query('year') year?: string) {
    return this.executivesService.findAll(current === 'true', year);
  }

  // PUBLIC: academic years that have executive terms — must be declared
  // before the ':identifier' catch-all below.
  @Public()
  @Get('years')
  @HttpCode(HttpStatus.OK)
  findYears() {
    return this.executivesService.findYearsWithExecutives();
  }

  // Self-service: the caller's own current term(s), driving the social-links
  // editor on the profile page. Requires auth (global guard); any logged-in
  // non-executive simply gets []. Must be declared before the ':identifier'
  // catch-all below.
  @Get('me')
  @HttpCode(HttpStatus.OK)
  findMyTerms(@CurrentUser() user: AuthUser) {
    return this.executivesService.findMyCurrentTerms(user.id);
  }

  // Self-service: current executives may edit the LinkedIn/X links shown on
  // their own public card. No @Can guard on purpose — the service itself
  // refuses callers without a current term.
  @Patch('me/socials')
  @HttpCode(HttpStatus.OK)
  updateMySocials(
    @Body() dto: UpdateMySocialsDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.executivesService.updateMySocials(user, dto, req);
  }

  // --- REFACTORED: Now accepts :identifier ---
  @Public()
  @Get(':identifier')
  @HttpCode(HttpStatus.OK)
  findOne(@Param('identifier') identifier: string) {
    return this.executivesService.findOne(identifier);
  }

  @Patch(':identifier')
  @Can('executives.appoint')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('identifier') identifier: string,
    @Body() updateExecutiveDto: UpdateExecutiveDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    const updatedExecutive = await this.executivesService.update(
      identifier,
      updateExecutiveDto,
      user,
      req,
    );

    return updatedExecutive;
  }

  @Delete(':identifier')
  @Can('executives.appoint')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('identifier') identifier: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    await this.executivesService.remove(identifier, user, req);
  }
}
