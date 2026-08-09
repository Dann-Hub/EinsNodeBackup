import { PaystackService } from './paystack.service';
import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';

@Module({
  imports: [HttpModule],
  providers: [PaystackService],
  exports: [PaystackService], // Must export to be used in PaymentsModule
})
export class PaystackModule {}
