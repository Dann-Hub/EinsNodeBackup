import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Can } from '../auth/can.decorator';
import type { AuthRequest } from '../users/users.controller';
import { PaymentAccountsService } from './payment-accounts.service';
import { CreatePaymentAccountDto } from './dto/create-payment-account.dto';
import { UpdatePaymentAccountDto } from './dto/update-payment-account.dto';
import { ResolveAccountQueryDto } from './dto/resolve-account.dto';
import { ListBanksQueryDto } from './dto/list-banks-query.dto';
import { PaginatedQueryDto } from './dto/paginated-query.dto';

// Writes are admin-only forever: Paystack subaccounts move real money, so
// creating/updating them (and the banks/resolve helpers that only serve the
// create form) is never grantable to a position permission. Reading is
// grantable: payment-accounts.view opens the list/detail routes (e.g. to the
// President), and GET /options is a label-only picker feed for bill managers
// — it exposes no subaccount codes and can't mutate anything.
@Controller('payment-accounts')
export class PaymentAccountsController {
  constructor(
    private readonly paymentAccountsService: PaymentAccountsService,
  ) {}

  // Active accounts as {id, businessName, bankName, accountNumber} for the
  // bill form's "collection account" select. Gated on bills.manage, not
  // ADMIN, because executives who manage bills need to pick from it.
  @Get('options')
  @Can('bills.manage')
  findOptions() {
    return this.paymentAccountsService.findOptions();
  }

  @Get('banks')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  listBanks(@Query() query: ListBanksQueryDto) {
    return this.paymentAccountsService.listBanks(query.channel);
  }

  // Same request/response shape as Paystack's GET /bank/resolve, so the
  // frontend can use Paystack's documented API pattern without the secret
  // key ever reaching the browser.
  @Get('resolve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  resolveAccount(@Query() query: ResolveAccountQueryDto) {
    return this.paymentAccountsService.resolveAccount(
      query.account_number,
      query.bank_code,
    );
  }

  @Get()
  @Can('payment-accounts.view')
  findAll() {
    return this.paymentAccountsService.findAll();
  }

  @Get(':id')
  @Can('payment-accounts.view')
  findOne(@Param('id') id: string) {
    return this.paymentAccountsService.findOne(id);
  }

  // Detail-page dashboard: gross received (local payments) vs settled /
  // pending payout (Paystack settlement API).
  @Get(':id/stats')
  @Can('payment-accounts.view')
  getStats(@Param('id') id: string) {
    return this.paymentAccountsService.getStats(id);
  }

  @Get(':id/settlements')
  @Can('payment-accounts.view')
  listSettlements(@Param('id') id: string, @Query() query: PaginatedQueryDto) {
    return this.paymentAccountsService.listSettlements(
      id,
      query.page,
      query.perPage,
    );
  }

  @Get(':id/transactions')
  @Can('payment-accounts.view')
  listTransactions(@Param('id') id: string, @Query() query: PaginatedQueryDto) {
    return this.paymentAccountsService.listTransactions(
      id,
      query.page,
      query.perPage,
    );
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  create(@Body() dto: CreatePaymentAccountDto, @Request() req: AuthRequest) {
    return this.paymentAccountsService.create(dto, req.user, req);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdatePaymentAccountDto,
    @Request() req: AuthRequest,
  ) {
    return this.paymentAccountsService.update(id, dto, req.user, req);
  }
}
