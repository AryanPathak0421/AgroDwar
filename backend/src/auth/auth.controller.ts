import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { config } from '../config.js';
import { SendOtpDto, VerifyOtpDto } from './auth.dto.js';
import { Public, SessionId } from './auth.guard.js';
import { AuthService } from './auth.service.js';

@ApiTags('Login')
@Controller('auth')
@Throttle({ default: { limit: config.authPerMinute, ttl: 60_000 } })
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('otp')
  @HttpCode(200)
  sendOtp(@Body() body: SendOtpDto) {
    return this.auth.sendOtp(body.mobile);
  }

  @Public()
  @Post('verify')
  @HttpCode(200)
  verifyOtp(@Body() body: VerifyOtpDto) {
    return this.auth.verifyOtp(body.mobile, body.code);
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(204)
  logOut(@SessionId() sessionId: string) {
    return this.auth.logOut(sessionId);
  }
}
