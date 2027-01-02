import { Controller, Headers, HttpCode, Param, Post, type RawBodyRequest, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public, UserId } from '../auth/auth.guard.js';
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

/** Set this address in the Razorpay Dashboard, for payment.captured, refund.processed and refund.failed. */
@ApiTags('Online payment')
@Controller('payments/razorpay')
export class WebhookController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Post()
  @HttpCode(204)
  hear(
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature = '',
    @Headers('x-razorpay-event-id') event = '',
  ) {
    return this.payments.hear(request.rawBody, signature, event);
  }
}
