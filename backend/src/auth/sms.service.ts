import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { config } from '../config.js';

/** The SMS gateway goes here once the client has an account and DLT approval. */
@Injectable()
export class SmsService {
  private readonly logger = new Logger('SMS');

  constructor() {
    if (config.production) {
      this.logger.warn('No SMS gateway is connected yet: the admin panel works, customers cannot log in.');
    }
  }

  async sendOtp(mobile: string, code: string) {
    if (config.production) {
      throw new ServiceUnavailableException('Login by OTP is not available yet');
    }
    this.logger.log(`Not sent (development). Code for ******${mobile.slice(-4)}: ${code}`);
  }
}
