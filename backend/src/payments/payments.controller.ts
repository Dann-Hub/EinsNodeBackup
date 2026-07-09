import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Req,
  BadRequestException,
  UnauthorizedException,
  Headers,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response, Request as ExpressRequest } from 'express';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { PaymentsService } from './payments.service';
import type { ActiveUserPayload } from '../common/types/active-user.type';
import type { PaystackWebhookEvent } from './payments.types';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentFilterDto } from './dto/payment-filter.dto';
import { DashboardGateway } from '../dashboard/dashboard.gateway';

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly dashboardGateway: DashboardGateway,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MEMBER)
  async create(
    @Body() dto: CreatePaymentDto,
    @CurrentUser() user: AuthUser,
    @Req() req: ExpressRequest,
  ) {
    const payment = await this.paymentsService.create(dto, user, req);

    // Trigger real-time updates
    this.dashboardGateway.emitAdminUpdate();
    this.dashboardGateway.emitUserUpdate(user.id);

    return payment;
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  findAll(@Query() filters: PaymentFilterDto) {
    return this.paymentsService.findAll(filters);
  }

  @Get('summary')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  getSummary(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.paymentsService.getSummary(startDate, endDate);
  }

  @Get(':identifier/receipt')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MEMBER)
  async downloadReceipt(
    @Param('identifier') identifier: string,
    @Res() res: Response,
  ) {
    return this.paymentsService.generateReceipt(identifier, res);
  }

  // Public by design (this is what the receipt QR code hits) — throttled
  // since receipt numbers are otherwise a walkable ID space.
  @Get('verify/:receiptNumber')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async verifyReceipt(@Param('receiptNumber') receiptNumber: string) {
    return this.paymentsService.verifyReceipt(receiptNumber);
  }

  /**
   * REFACTORED: Now accepts both filters (to export search results)
   * and the specific exportType (debtors, none, etc.)
   */
  @Get('export')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async exportPayments(
    @Query() filters: PaymentFilterDto,
    @Query('exportType')
    exportType: 'all' | 'full' | 'partial' | 'none' | 'debtors',
    @Res() res: Response,
  ) {
    return this.paymentsService.exportPaymentsToExcel(res, filters, exportType);
  }

  @Get('bulk-template')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async downloadBulkUploadTemplate(@Res() res: Response) {
    return this.paymentsService.generateBulkUploadTemplate(res);
  }

  @Post('bulk-upload')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('file'))
  async uploadPayments(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
    @Req() req: ExpressRequest,
  ) {
    if (!file)
      throw new BadRequestException('No Excel file provided for upload');

    const results = await this.paymentsService.processBulkUpload(
      file.buffer,
      user,
      req,
    );

    this.dashboardGateway.emitAdminUpdate();

    return results;
  }

  @Get('debtors')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async getDebtors(
    @Query('academicYear') academicYear: string,
    @Query('paymentType') paymentType: string,
    @Query('debtType') debtType: 'ALL' | 'PARTIAL' | 'NONE',
  ) {
    return this.paymentsService.findDebtors({
      academicYear,
      paymentType,
      debtType,
    });
  }

  @Get('history/:identifier')
  @UseGuards(JwtAuthGuard, RolesGuard)
  // Adjust roles as needed (e.g., ADMIN only, or ADMIN + MEMBER)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MEMBER)
  async getMemberHistoryByIdentifier(
    @Param('identifier') identifier: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.findMemberHistoryByIdentifier(
      identifier,
      user,
    );
  }

  //********** PAYSTACK ************//
  @Post('initialize')
  async initialize(
    @Body() dto: CreatePaymentDto,
    // Add the question mark after user to make it optional ▼
    @Req() req: { user?: ActiveUserPayload },
  ) {
    // Use optional chaining just in case
    return await this.paymentsService.initializePayment(dto, req?.user);
  }

  @Post('webhook')
  async webhook(
    @Headers('x-paystack-signature') signature: string,
    @Body() body: PaystackWebhookEvent, // Use the interface here too!
    @Req() req: RawBodyRequest<ExpressRequest>,
  ) {
    console.log('\n--- WEBHOOK RECEIVED ---');
    console.log('Event Type:', body?.event);

    if (!req.rawBody) {
      throw new UnauthorizedException('Missing request body');
    }

    return await this.paymentsService.handleWebhook(
      body,
      signature,
      req.rawBody,
    );
  }
}
