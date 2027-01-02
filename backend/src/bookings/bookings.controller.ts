import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserId } from '../auth/auth.guard.js';
import { QuoteAnswerDto, RequestDto, ReviewDto } from './bookings.dto.js';
import { BookingsService } from './bookings.service.js';
import { type Kind, KINDS } from './rules.js';

/** Every call answers with all bookings and requests, so the app always shows the latest. */
@ApiTags('Bookings and requests')
@ApiBearerAuth()
@Controller()
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get('bookings')
  get(@UserId() userId: string) {
    return this.bookings.activity(userId);
  }

  /** `kind`: service, amc, order, rental, drone or b2b. */
  @Post('bookings/:kind')
  book(@UserId() userId: string, @Param('kind') kind: string, @Body() body: object) {
    if (!KINDS.includes(kind as Kind)) {
      throw new NotFoundException('This kind of booking does not exist');
    }
    return this.bookings.book(userId, kind as Kind, body);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(200)
  cancel(@UserId() userId: string, @Param('id') id: string) {
    return this.bookings.cancel(userId, id);
  }

  @Post('bookings/:id/cash')
  @HttpCode(200)
  payCash(@UserId() userId: string, @Param('id') id: string) {
    return this.bookings.payCash(userId, id);
  }

  @Post('bookings/:id/quote')
  @HttpCode(200)
  quote(@UserId() userId: string, @Param('id') id: string, @Body() body: QuoteAnswerDto) {
    return this.bookings.answerQuote(userId, id, body);
  }

  @Post('bookings/:id/review')
  @HttpCode(200)
  review(@UserId() userId: string, @Param('id') id: string, @Body() body: ReviewDto) {
    return this.bookings.review(userId, id, body);
  }

  @Post('requests')
  ask(@UserId() userId: string, @Body() body: RequestDto) {
    return this.bookings.ask(userId, body);
  }
}
