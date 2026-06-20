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
  // ParseFilePipe,
  // FileTypeValidator,
  // MaxFileSizeValidator,
  // ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';
// import { diskStorage } from 'multer';
// import { extname } from 'path';
import { UserRole } from '@prisma/client';

import { MembersService } from './members.service';
import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { MemberQueryDto } from './dto/member-query.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('members')
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard, RolesGuard) // RolesGuard added to enforce role checks
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  create(@Body() dto: CreateMemberDto) {
    return this.membersService.create(dto);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard) // RolesGuard added to enforce role checks
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  findAll(@Query() query: MemberQueryDto) {
    return this.membersService.findAll(query);
  }

  // 1. Fetch single member
  @Get(':identifier')
  async findOne(@Param('identifier') identifier: string) {
    return this.membersService.findOne(identifier);
  }

  // 2. Update member
  @Patch(':identifier')
  async update(
    @Param('identifier') identifier: string,
    @Body() updateMemberDto: UpdateMemberDto,
  ) {
    return this.membersService.update(identifier, updateMemberDto);
  }

  // 3. Delete member
  @Delete(':identifier')
  async remove(@Param('identifier') identifier: string) {
    return this.membersService.remove(identifier);
  }

  // 4. Payment History
  @Get(':identifier/payments')
  async getPaymentHistory(@Param('identifier') identifier: string) {
    return this.membersService.getPaymentHistory(identifier);
  }

  // 5. Photo Upload (If you have it set up this way)
  @Post(':identifier/photo')
  @UseInterceptors(FileInterceptor('photo'))
  async uploadPhoto(
    @Param('identifier') identifier: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    // ... your file handling logic ...
    return this.membersService.uploadPhoto(identifier, file.filename);
  }

  @Post('bulk-upload')
  @UseGuards(JwtAuthGuard, RolesGuard) // RolesGuard added to enforce role checks
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('file'))
  async bulkUploadMembers(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException(
        'No file uploaded. Please attach an Excel file.',
      );
    }

    // Accept standard Excel formats (.xlsx and .xls)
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

    return this.membersService.processBulkUpload(file);
  }
}
