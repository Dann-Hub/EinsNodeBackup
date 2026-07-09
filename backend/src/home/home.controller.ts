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
import { diskStorage } from 'multer';
import { extname } from 'path';
import { UserRole } from '@prisma/client';
import { HomeService } from './home.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import type { AuthRequest } from '../users/users.controller';

const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
];
const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|gif|webp)$/i;

@Controller('home')
export class HomeController {
  constructor(
    private readonly homeService: HomeService,
    private readonly dashboardGateway: DashboardGateway,
  ) {}

  // PUBLIC: registered member count, chapter count, founding year for the homepage stats strip
  @Get('stats')
  @HttpCode(HttpStatus.OK)
  getStats() {
    return this.homeService.getStats();
  }

  // PUBLIC: the currently active homepage hero photo, if one has been set
  @Get('hero-image')
  @HttpCode(HttpStatus.OK)
  getHeroImage() {
    return this.homeService.getHeroImage();
  }

  // ADMIN ONLY: replace the homepage hero photo
  @Post('hero-image')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @UseInterceptors(
    FileInterceptor('image', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, cb) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          cb(null, `${uniqueSuffix}${ext}`);
        },
      }),
      fileFilter: (req, file, cb) => {
        if (
          !ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype) ||
          !ALLOWED_IMAGE_EXTENSIONS.test(file.originalname)
        ) {
          return cb(
            new BadRequestException(
              'Invalid file format. Only JPEG, PNG, GIF, or WEBP images are allowed.',
            ),
            false,
          );
        }
        cb(null, true);
      },
      limits: {
        fileSize: 5 * 1024 * 1024, // 5MB
      },
    }),
  )
  async uploadHeroImage(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: AuthRequest,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    const result = await this.homeService.setHeroImage(
      file.filename,
      req.user,
    );

    // ⚡ REAL-TIME TRIGGERS
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitGlobalUpdate();

    return result;
  }
}
