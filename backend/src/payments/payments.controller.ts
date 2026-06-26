import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
  Request,
} from '@nestjs/common';
import type { Response } from 'express';
// FIX: Imported with "import type" to satisfy emitDecoratorMetadata + isolatedModules
import type { Request as ExpressRequest } from 'express';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { PaymentsService } from './payments.service';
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
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  async create(
    @Body() dto: CreatePaymentDto,
    @CurrentUser() user: AuthUser,
    @Request() req: ExpressRequest, // <-- 3. Extract the req object
  ) {
    // 4. Pass the req object to the service
    const payment = await this.paymentsService.create(dto, user, req);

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
  getSummary() {
    return this.paymentsService.getSummary();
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

  @Get('verify/:receiptNumber')
  verifyReceipt(@Param('receiptNumber') receiptNumber: string) {
    return this.paymentsService.verifyReceipt(receiptNumber);
  }
}
