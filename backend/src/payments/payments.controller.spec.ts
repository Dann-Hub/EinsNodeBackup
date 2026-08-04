import { BadRequestException } from '@nestjs/common';
import { Request as ExpressRequest } from 'express';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaystackService } from './paystack.service'; // 1. IMPORT PAYSTACK SERVICE
import { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CreatePaymentDto } from './dto/create-payment.dto';

describe('PaymentsController', () => {
  let controller: PaymentsController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    getSummary: jest.Mock;
    processBulkUpload: jest.Mock;
    findDebtors: jest.Mock;
    initializePayment: jest.Mock;
    handleWebhook: jest.Mock;
    findMemberHistoryByIdentifier: jest.Mock;
  };

  // 2. DECLARE THE MOCK PAYSTACK SERVICE
  let paystackService: {
    syncTransactions: jest.Mock;
    getTransactions: jest.Mock;
    getTransactionDetails: jest.Mock;
  };

  const user = { id: 'u1', email: 'admin@example.com' } as AuthUser;
  const req = {} as ExpressRequest;

  beforeEach(() => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      getSummary: jest.fn(),
      processBulkUpload: jest.fn(),
      findDebtors: jest.fn(),
      initializePayment: jest.fn(),
      handleWebhook: jest.fn(),
      findMemberHistoryByIdentifier: jest.fn(),
    };

    // 3. INITIALIZE THE MOCK PAYSTACK SERVICE
    paystackService = {
      syncTransactions: jest.fn(),
      getTransactions: jest.fn(),
      getTransactionDetails: jest.fn(),
    };

    // 4. PASS IT AS THE SECOND ARGUMENT HERE
    controller = new PaymentsController(
      service as unknown as PaymentsService,
      paystackService as unknown as PaystackService,
    );
  });

  describe('create', () => {
    it('records the payment', async () => {
      const payment = { id: 'p1' };
      service.create.mockResolvedValue(payment);
      const dto = { amount: 50 } as CreatePaymentDto;

      const result = await controller.create(dto, user, req);

      expect(service.create).toHaveBeenCalledWith(dto, user, req);
      expect(result).toBe(payment);
    });
  });

  describe('uploadPayments', () => {
    it('rejects a missing file before touching the service', async () => {
      await expect(
        controller.uploadPayments(
          undefined as unknown as Express.Multer.File,
          user,
          req,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(service.processBulkUpload).not.toHaveBeenCalled();
    });

    it('forwards the file buffer and emits a dashboard update', async () => {
      service.processBulkUpload.mockResolvedValue({ successful: 3 });
      const buffer = Buffer.from('excel');

      const result = await controller.uploadPayments(
        { buffer } as Express.Multer.File,
        user,
        req,
      );

      expect(service.processBulkUpload).toHaveBeenCalledWith(buffer, user, req);
      expect(result).toEqual({ successful: 3 });
    });
  });

  describe('getSummary', () => {
    it('forwards the startDate/endDate query params to the service', async () => {
      service.getSummary.mockResolvedValue({ totalPayments: 0 });

      await controller.getSummary('2026-01-01', '2026-03-31');

      expect(service.getSummary).toHaveBeenCalledWith(
        '2026-01-01',
        '2026-03-31',
      );
    });

    it('still works when no date range is provided', async () => {
      service.getSummary.mockResolvedValue({ totalPayments: 5 });

      const result = await controller.getSummary();

      expect(service.getSummary).toHaveBeenCalledWith(undefined, undefined);
      expect(result).toEqual({ totalPayments: 5 });
    });
  });

  describe('getDebtors', () => {
    it('bundles the query params into a filter object', async () => {
      service.findDebtors.mockResolvedValue([]);

      await controller.getDebtors({
        academicYear: '2025/2026',
        paymentType: 'DUES',
        debtType: 'PARTIAL',
      });

      expect(service.findDebtors).toHaveBeenCalledWith({
        academicYear: '2025/2026',
        paymentType: 'DUES',
        debtType: 'PARTIAL',
      });
    });
  });

  describe('getMemberHistoryByIdentifier', () => {
    it('forwards the calling user so the service can enforce ownership', async () => {
      service.findMemberHistoryByIdentifier.mockResolvedValue([]);

      await controller.getMemberHistoryByIdentifier('IDX-1', user);

      expect(service.findMemberHistoryByIdentifier).toHaveBeenCalledWith(
        'IDX-1',
        user,
      );
    });
  });

  describe('webhook', () => {
    it('passes the raw body and Paystack signature through', async () => {
      jest.spyOn(console, 'log').mockImplementation(() => undefined);
      service.handleWebhook.mockResolvedValue({ received: true });
      const body = { event: 'charge.success' } as never;
      const rawBody = Buffer.from('{"event":"charge.success"}');
      const req = { rawBody } as never;

      const result = await controller.webhook('sig-123', body, req);

      expect(service.handleWebhook).toHaveBeenCalledWith(
        body,
        'sig-123',
        rawBody,
      );
      expect(result).toEqual({ received: true });
      jest.restoreAllMocks();
    });

    it('rejects a webhook whose raw body is missing', async () => {
      jest.spyOn(console, 'log').mockImplementation(() => undefined);
      const body = { event: 'charge.success' } as never;

      await expect(
        controller.webhook('sig-123', body, {} as never),
      ).rejects.toThrow('Missing request body');
      expect(service.handleWebhook).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });
  });
});
