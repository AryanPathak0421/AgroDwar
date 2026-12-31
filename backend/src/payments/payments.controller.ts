import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserId } from '../auth/auth.guard.js';
import { PaymentsService } from './payments.service.js';

@ApiTags('Online payment')
@ApiBearerAuth()
@Controller('bookings/:id/pay')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post()
  @HttpCode(200)
  start(@UserId() userId: string, @Param('id') id: string) {
    return this.payments.start(userId, id);
  }

  /** After the payment page has closed, however it ended. */
  @Post('check')
  @HttpCode(200)
  check(@UserId() userId: string, @Param('id') id: string) {
    return this.payments.check(userId, id);
  }
}
