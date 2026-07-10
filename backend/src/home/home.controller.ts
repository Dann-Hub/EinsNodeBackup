import {
  Controller,
  Get,
  Post,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Request,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '@prisma/client';
import { HomeService } from './home.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import { imageUploadOptions } from '../storage/image-upload.options';
import type { AuthRequest } from '../users/users.controller';

@Controller('home')
export class HomeController {
  constructor(
    private readonly homeService: HomeService,
    private readonly dashboardGateway: DashboardGateway,
  ) {}

  // PUBLIC: registered member count, chapter count, founding year for the homepage stats strip
  @Public()
  @Get('stats')
  @HttpCode(HttpStatus.OK)
  getStats() {
    return this.homeService.getStats();
  }

  // PUBLIC: the currently active homepage hero photo, if one has been set
  @Public()
  @Get('hero-image')
  @HttpCode(HttpStatus.OK)
  getHeroImage() {
    return this.homeService.getHeroImage();
  }

  // ADMIN ONLY: replace the homepage hero photo
  @Post('hero-image')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async uploadHeroImage(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: AuthRequest,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    const result = await this.homeService.setHeroImage(file, req.user);

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return result;
  }
}
