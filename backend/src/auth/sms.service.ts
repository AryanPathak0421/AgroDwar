import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { config } from '../config.js';

/** The SMS gateway goes here once the client has an account and DLT approval. */
@Injectable()
export class SmsService {
  private readonly logger = new Logger('SMS');

  constructor() {
    if (config.production) {
      this.logger.warn('No SMS gateway is connected yet: only the numbers in OTP_TESTERS can log in.');
    }
  }

  async sendOtp(mobile: string, code: string) {
    if (config.production && !config.otpTesters.includes(mobile)) {
      throw new ServiceUnavailableException('Login is not open yet. Please try again later');
    }
    this.logger.log(`Not sent. Code for ******${mobile.slice(-4)}: ${code}`);
  }
}
