import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Res,
} from '@nestjs/common';
import { AppService } from './app.service';
import { join } from 'path';
import type { Response } from 'express';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  getStatus() {
    // Update this method name
    return this.appService.getStatus(); // Call the renamed service method
  }

  @Get('uploads/:filename')
  serveAvatar(@Param('filename') filename: string, @Res() res: Response): void {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.sendFile(filename, {
      root: join(process.cwd(), 'uploads'),
    });
  }
}
