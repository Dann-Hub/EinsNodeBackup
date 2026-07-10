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
import type { AuthRequest } from '../users/users.controller';
import { PaymentAccountsService } from './payment-accounts.service';
import { CreatePaymentAccountDto } from './dto/create-payment-account.dto';
import { UpdatePaymentAccountDto } from './dto/update-payment-account.dto';
import { ResolveAccountQueryDto } from './dto/resolve-account.dto';
import { ListBanksQueryDto } from './dto/list-banks-query.dto';

@Controller('payment-accounts')
export class PaymentAccountsController {
  constructor(
    private readonly paymentAccountsService: PaymentAccountsService,
  ) {}

  @Get('banks')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  listBanks(@Query() query: ListBanksQueryDto) {
    return this.paymentAccountsService.listBanks(query.channel);
  }

  // Same request/response shape as Paystack's GET /bank/resolve, so the
  // frontend can use Paystack's documented API pattern without the secret
  // key ever reaching the browser.
  @Get('resolve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  resolveAccount(@Query() query: ResolveAccountQueryDto) {
    return this.paymentAccountsService.resolveAccount(
      query.account_number,
      query.bank_code,
    );
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  findAll() {
    return this.paymentAccountsService.findAll();
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  findOne(@Param('id') id: string) {
    return this.paymentAccountsService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  create(@Body() dto: CreatePaymentAccountDto, @Request() req: AuthRequest) {
    return this.paymentAccountsService.create(dto, req.user, req);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdatePaymentAccountDto,
    @Request() req: AuthRequest,
  ) {
    return this.paymentAccountsService.update(id, dto, req.user, req);
  }
}
