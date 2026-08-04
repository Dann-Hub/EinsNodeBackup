import {
  Body,
  Controller,
  Get,
  Logger,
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
import { Can } from '../auth/can.decorator';
import { Public } from '../auth/public.decorator';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { PaymentsService } from './payments.service';
import type { ActiveUserPayload } from '../common/types/active-user.type';
import type { PaystackWebhookEvent } from './payments.types';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentFilterDto } from './dto/payment-filter.dto';
import { PaystackService } from './paystack.service';

@Controller('payments')
export class PaymentsController {
  private readonly logger = new Logger(PaymentsController.name);

  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly paystackService: PaystackService,
  ) {}

  // Recording manual/offline payments is staff work — members pay online
  // through the public /payments/initialize + webhook flow instead.
  @Post()
  @Can('payments.record')
  async create(
    @Body() dto: CreatePaymentDto,
    @CurrentUser() user: AuthUser,
    @Req() req: ExpressRequest,
  ) {
    const payment = await this.paymentsService.create(dto, user, req);

    // Trigger real-time updates

    return payment;
  }

  @Get()
  @Can('payments.view')
  findAll(@Query() filters: PaymentFilterDto) {
    return this.paymentsService.findAll(filters);
  }

  @Get('summary')
  @Can('payments.view')
  getSummary(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.paymentsService.getSummary(startDate, endDate);
  }

  // Any authenticated caller; the service restricts plain members (no
  // payments.view) to receipts for their own payments.
  @Get(':identifier/receipt')
  async downloadReceipt(
    @Param('identifier') identifier: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    return this.paymentsService.generateReceipt(identifier, res, user);
  }

  // Public by design (this is what the receipt QR code hits) — throttled
  // since receipt numbers are otherwise a walkable ID space.
  @Public()
  @Get('verify/:receiptNumber')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async verifyReceipt(@Param('receiptNumber') receiptNumber: string) {
    return this.paymentsService.verifyReceipt(receiptNumber);
  }

  // PUBLIC: the /verify page's search-by-member mode. Without query params it
  // resolves the member and lists the bills applicable to them; with
  // paymentType+academicYear it reports that bill's settlement status.
  // Discloses nothing the public surface doesn't already (name via
  // GET /members/:identifier, settlement via the initialize endpoint's
  // settled-bill rejection), and identifiers are a walkable space, so it gets
  // the same throttle as receipt verification.
  @Public()
  @Get('verify-member/:identifier')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async verifyMemberPayment(
    @Param('identifier') identifier: string,
    @Query('paymentType') paymentType?: string,
    @Query('academicYear') academicYear?: string,
  ) {
    // Both-or-neither: one filter on its own can't identify a bill.
    if (!!paymentType?.trim() !== !!academicYear?.trim()) {
      throw new BadRequestException(
        'paymentType and academicYear must be provided together',
      );
    }
    return this.paymentsService.verifyMemberPayment(
      identifier,
      paymentType?.trim() || undefined,
      academicYear?.trim() || undefined,
    );
  }

  /**
   * REFACTORED: Now accepts both filters (to export search results)
   * and the specific exportType (debt-management, none, etc.)
   */
  @Get('export')
  @Can('payments.export')
  async exportPayments(
    @Query() filters: PaymentFilterDto,
    @Query('exportType')
    exportType: 'all' | 'full' | 'partial' | 'none' | 'debtors',
    @Res() res: Response,
  ) {
    return this.paymentsService.exportPaymentsToExcel(res, filters, exportType);
  }

  @Get('bulk-template')
  @Can('payments.record')
  async downloadBulkUploadTemplate(@Res() res: Response) {
    return this.paymentsService.generateBulkUploadTemplate(res);
  }

  @Post('bulk-upload')
  @Can('payments.record')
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

    return results;
  }

  @Get('debtors')
  @Can('payments.view')
  async getDebtors(
    @Query()
    query: {
      academicYear: string;
      paymentType: string;
      debtType?: 'ALL' | 'PARTIAL' | 'NONE';
      search?: string;
      level?: string;
      department?: string;
      programme?: string;
      page?: string;
      limit?: string;
    },
  ) {
    return this.paymentsService.findDebtors(query);
  }

  // Any authenticated caller; the service restricts plain members (no
  // payments.view) to their own history.
  @Get('history/:identifier')
  async getMemberHistoryByIdentifier(
    @Param('identifier') identifier: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.findMemberHistoryByIdentifier(identifier, user);
  }

  //********** PAYSTACK ************//
  // PUBLIC: anonymous payers on /pay start checkout here. OptionalJwtAuthGuard
  // populates req.user for logged-in payers so the audit log can attribute them.
  // Throttled: each request triggers an outbound Paystack call, and the
  // settled-bill rejection necessarily reveals whether a member has paid —
  // rate-limiting keeps that from being enumerable at scale.
  @Public()
  @Post('initialize')
  @UseGuards(OptionalJwtAuthGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async initialize(
    @Body() dto: CreatePaymentDto,
    @Req() req: { user?: ActiveUserPayload },
  ) {
    // Use optional chaining just in case
    return await this.paymentsService.initializePayment(dto, req?.user);
  }

  // PUBLIC: the browser calls this from Paystack's onSuccess callback so the
  // payment is recorded even when webhook delivery fails. Safe anonymously:
  // the service re-verifies the reference against Paystack's API (the caller
  // supplies nothing but the reference) and recording is idempotent on it.
  // Throttled since it triggers an outbound Paystack call per request.
  @Public()
  @Post('confirm/:reference')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async confirmTransaction(@Param('reference') reference: string) {
    return this.paymentsService.confirmTransaction(reference);
  }

  // PUBLIC: called by Paystack's servers — authenticity is enforced by the
  // HMAC signature check over the raw body, not by a session.
  @Public()
  @Post('webhook')
  async webhook(
    @Headers('x-paystack-signature') signature: string,
    @Body() body: PaystackWebhookEvent, // Use the interface here too!
    @Req() req: RawBodyRequest<ExpressRequest>,
  ) {
    this.logger.log(`Paystack webhook received: event=${body?.event}`);

    if (!req.rawBody) {
      this.logger.warn('Rejected Paystack webhook: missing raw request body');
      throw new UnauthorizedException('Missing request body');
    }

    return await this.paymentsService.handleWebhook(
      body,
      signature,
      req.rawBody,
    );
  }

  // 1. Sync Route
  @Post('paystack/sync')
  @Can('payments.record') // Require admin permissions to trigger sync
  syncPaystack() {
    // Note: Assuming PrismaService is injected into PaymentsController as 'prisma'
    // If not, you must add 'private readonly prisma: PrismaService' to the controller constructor.
    return this.paystackService.syncTransactions(
      this.paymentsService['prisma'],
    );
  }

  // 2. List & Filter Route
  @Get('paystack')
  @Can('payments.view')
  getPaystackTransactions(
    @Query('status') status?: string,
    @Query('paymentType') paymentType?: string,
    @Query('search') search?: string,
    @Query('channel') channel?: string,
    @Query('year') year?: string,
    @Query('month') month?: string,
    @Query('day') day?: string,
  ) {
    return this.paystackService.getTransactions(
      this.paymentsService['prisma'],
      {
        status,
        paymentType,
        search,
        channel,
        year,
        month,
        day,
      },
    );
  }

  // 3. Detailed View Route
  @Get('paystack/:id')
  @Can('payments.view')
  getPaystackTransactionDetails(@Param('id') id: string) {
    return this.paystackService.getTransactionDetails(
      this.paymentsService['prisma'],
      id,
    );
  }
}
