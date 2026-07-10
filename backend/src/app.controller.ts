import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { AppService } from './app.service';
import { Public } from './auth/public.decorator';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // Health check — must stay reachable for Cloud Run probes
  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  getStatus() {
    // Update this method name
    return this.appService.getStatus(); // Call the renamed service method
  }
}
