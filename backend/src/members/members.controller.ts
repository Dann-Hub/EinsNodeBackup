import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  HttpCode,
  HttpStatus,
  BadRequestException,
  Request,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '@prisma/client';
import { MembersService } from './members.service';
import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { MemberQueryDto } from './dto/member-query.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import type { AuthRequest } from '../users/users.controller';
import { diskStorage } from 'multer';
import { extname } from 'path';

@Controller('members')
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Post()
  // @UseGuards(JwtAuthGuard, RolesGuard)
  @HttpCode(HttpStatus.CREATED)
  // @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  create(@Body() dto: CreateMemberDto, @Request() req: AuthRequest) {
    // FIX: Passed req as the 3rd argument
    return this.membersService.create(dto, req.user, req);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  findAll(@Query() query: MemberQueryDto) {
    return this.membersService.findAll(query);
  }

  @Get(':identifier')
  @UseGuards(OptionalJwtAuthGuard)
  async findOne(
    @Param('identifier') identifier: string,
    @CurrentUser() user: AuthUser | null,
  ) {
    return this.membersService.findOneForRequest(identifier, user?.role);
  }

  @Patch(':identifier')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async update(
    @Param('identifier') identifier: string,
    @Body() updateMemberDto: UpdateMemberDto,
    @Request() req: AuthRequest,
  ) {
    return this.membersService.update(
      identifier,
      updateMemberDto,
      req.user,
      req,
    );
  }

  @Delete(':identifier')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async remove(
    @Param('identifier') identifier: string,
    @Request() req: AuthRequest,
  ) {
    // FIX: Passed req as the 3rd argument
    return this.membersService.remove(identifier, req.user, req);
  }

  @Get(':identifier/payments')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async getPaymentHistory(@Param('identifier') identifier: string) {
    return this.membersService.getPaymentHistory(identifier);
  }

  @Get('me/profile')
  @UseGuards(JwtAuthGuard)
  async getMyProfile(@Request() req: AuthRequest) {
    const member = await this.membersService.findMemberByUserId(req.user.id);
    return member;
  }

  @Post('bulk-upload')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('file'))
  async bulkUploadMembers(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: AuthRequest,
  ) {
    if (!file) {
      throw new BadRequestException(
        'No file uploaded. Please attach an Excel file.',
      );
    }

    const allowedMimeTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
    ];

    if (
      !allowedMimeTypes.includes(file.mimetype) &&
      !file.originalname.match(/\.(xlsx|xls)$/)
    ) {
      throw new BadRequestException(
        'Invalid file format. Only Excel (.xlsx or .xls) files are allowed.',
      );
    }

    // FIX: Passed req as the 3rd argument
    return this.membersService.processBulkUpload(file, req.user, req);
  }

  @Post(':identifier/photo')
  @UseGuards(JwtAuthGuard, RolesGuard)
  // Make sure you actually added UserRole.MEMBER here!
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MEMBER)
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: diskStorage({
        destination: './uploads', // <-- Make sure you create an "uploads" folder in your backend root!
        filename: (req, file, cb) => {
          // Generates a random name like 1684309834-482934.jpg
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          cb(null, `${uniqueSuffix}${ext}`);
        },
      }),
      fileFilter: (req, file, cb) => {
        const allowedMimeTypes = [
          'image/jpeg',
          'image/png',
          'image/gif',
          'image/webp',
        ];
        const allowedExtensions = /\.(jpe?g|png|gif|webp)$/i;

        if (
          !allowedMimeTypes.includes(file.mimetype) ||
          !allowedExtensions.test(file.originalname)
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
  async uploadPhoto(
    @Param('identifier') identifier: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: AuthRequest,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    return this.membersService.uploadPhoto(
      identifier,
      file.filename, // This will now actually exist!
      req.user,
      req,
    );
  }
}
