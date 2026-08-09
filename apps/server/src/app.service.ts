import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  /**
   * Health check endpoint to verify the service is running.
   */
  getStatus() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      message: 'Backend is operational',
    };
  }
}
