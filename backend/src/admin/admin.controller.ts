import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, Req, Res, UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Public } from '../auth/auth.guard.js';
import { config } from '../config.js';
import {
  AdminAuthService, AdminGuard, type AdminRequest, COOKIE, cookieOf, SESSION_LIFE,
} from './admin-auth.service.js';
import { AdminBroadcastsService } from './admin-broadcasts.service.js';
import { AdminBookingsService } from './admin-bookings.service.js';
import { AdminCatalogService } from './admin-catalog.service.js';
import { AdminOverviewService } from './admin-overview.service.js';
import { AdminSubscriptionsService } from './admin-subscriptions.service.js';
import {
  AssignDto, BookingsDto, BroadcastDto, CancelDto, ChargeDto, CustomersDto, LoginDto, MoneyDto, PageDto, PaymentDto, PayoutDto, PeriodDto,
  QuoteDto, ReplyDto, RequestsDto, SettingsDto, ShownDto, StepDto, SubscribeDto, TrendsDto, VisitDto,
} from './admin.dto.js';

// Scripts cannot read it, other sites cannot use it, and it goes to these calls only.
const cookie = {
  httpOnly: true,
  sameSite: 'strict',
  secure: config.production,
  path: '/v1/admin',
} as const;

/** `Public` means no customer login; AdminGuard asks for an admin instead. */
@ApiExcludeController()
@Public()
@Controller('admin')
export class AdminLoginController {
  constructor(private readonly auth: AdminAuthService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: config.authPerMinute, ttl: 60_000 } })
  async logIn(@Body() body: LoginDto, @Res({ passthrough: true }) response: Response) {
    const { token, email } = await this.auth.logIn(body.email, body.password);
    response.cookie(COOKIE, token, { ...cookie, maxAge: SESSION_LIFE });
    return { email };
  }

  @Post('logout')
  @HttpCode(204)
  async logOut(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = cookieOf(request);
    if (token) {
      await this.auth.logOut(token);
    }
    response.clearCookie(COOKIE, cookie);
  }
}

@ApiExcludeController()
@Public()
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly catalog: AdminCatalogService,
    private readonly bookings: AdminBookingsService,
    private readonly overview: AdminOverviewService,
    private readonly subscriptions: AdminSubscriptionsService,
    private readonly broadcasts: AdminBroadcastsService,
  ) {}

  @Get('me')
  me(@Req() request: AdminRequest) {
    return request.admin;
  }

  @Get('dashboard')
  dashboard() {
    return this.overview.dashboard();
  }
  @Get('trends')
  trends(@Query() query: TrendsDto) {
    return this.overview.trends(query);
  }

  @Get('customers')
  customers(@Query() query: CustomersDto) {
    return this.overview.customers(query);
  }

  /* Lists that are edited; see `lists` in the service. */

  @Get('lists/:list')
  all(@Param('list') list: string) {
    return this.catalog.all(list);
  }
  @Post('lists/:list')
  add(@Param('list') list: string, @Body() body: object) {
    return this.catalog.add(list, body);
  }
  @Put('lists/:list/:id')
  change(@Param('list') list: string, @Param('id') id: string, @Body() body: object) {
    return this.catalog.change(list, id, body);
  }
  @Delete('lists/:list/:id')
  @HttpCode(204)
  remove(@Param('list') list: string, @Param('id') id: string) {
    return this.catalog.remove(list, id);
  }
  /** What each machine is doing and has earned. */
  @Get('machine-use')
  machineUse() {
    return this.catalog.machineUse();
  }
  @Post('photos')
  savePhoto(@Req() request: Request) {
    return this.catalog.savePhoto(request.body);
  }

  /* Bookings: every change answers with the whole booking. */

  @Get('bookings')
  list(@Query() query: BookingsDto) {
    return this.bookings.list(query);
  }
  @Get('bookings/:number')
  one(@Param('number', ParseIntPipe) number: number) {
    return this.bookings.one(number);
  }
  @Post('bookings/:number/step')
  step(@Param('number', ParseIntPipe) number: number, @Body() body: StepDto) {
    return this.bookings.step(number, body);
  }
  @Post('bookings/:number/vendor')
  assign(@Param('number', ParseIntPipe) number: number, @Body() body: AssignDto) {
    return this.bookings.assign(number, body);
  }
  @Post('bookings/:number/charge')
  charge(@Param('number', ParseIntPipe) number: number, @Body() body: ChargeDto) {
    return this.bookings.charge(number, body);
  }
  @Post('bookings/:number/visit')
  visit(@Param('number', ParseIntPipe) number: number, @Body() body: VisitDto) {
    return this.bookings.visit(number, body);
  }
  @Post('bookings/:number/quote')
  quote(@Param('number', ParseIntPipe) number: number, @Body() body: QuoteDto) {
    return this.bookings.quote(number, body);
  }
  @Post('bookings/:number/cancel')
  cancel(@Param('number', ParseIntPipe) number: number, @Body() body: CancelDto) {
    return this.bookings.cancel(number, body);
  }
  @Post('bookings/:number/payment')
  pay(
    @Param('number', ParseIntPipe) number: number,
    @Body() body: PaymentDto,
    @Req() request: AdminRequest,
  ) {
    return this.bookings.pay(number, body, request.admin!.email);
  }

  @Get('payments')
  payments(@Query() query: PageDto) {
    return this.overview.payments(query);
  }
  @Post('payouts')
  payout(@Body() body: PayoutDto, @Req() request: AdminRequest) {
    return this.overview.payout(body, request.admin!.email);
  }

  /* Subscriptions of vendors: every change answers with the whole list. */

  @Get('subscriptions')
  allSubscriptions() {
    return this.subscriptions.all();
  }
  @Post('vendors/:id/subscription')
  subscribe(@Param('id') id: string, @Body() body: SubscribeDto, @Req() request: AdminRequest) {
    return this.subscriptions.start(id, body, request.admin!.email);
  }
  @Post('subscriptions/:id/payment')
  paySubscription(@Param('id', ParseIntPipe) id: number, @Body() body: MoneyDto, @Req() request: AdminRequest) {
    return this.subscriptions.pay(id, body, request.admin!.email);
  }
  @Post('subscriptions/:id/cancel')
  cancelSubscription(@Param('id', ParseIntPipe) id: number, @Body() body: CancelDto) {
    return this.subscriptions.cancel(id, body);
  }

  @Get('report')
  report(@Query() query: PeriodDto) {
    return this.overview.report(query);
  }

  @Get('reviews')
  reviews(@Query() query: PageDto) {
    return this.overview.reviews(query);
  }
  @Get('requests')
  requests(@Query() query: RequestsDto) {
    return this.overview.requests(query);
  }
  @Post('requests/:id/reply')
  reply(@Param('id', ParseIntPipe) id: number, @Body() body: ReplyDto) {
    return this.overview.reply(id, body);
  }

  @Get('broadcasts')
  allBroadcasts(@Query() query: PageDto) {
    return this.broadcasts.list(query);
  }
  @Post('broadcasts')
  broadcast(@Body() body: BroadcastDto, @Req() request: AdminRequest) {
    return this.broadcasts.send(body, request.admin!.email);
  }
  @Put('broadcasts/:id/active')
  showBroadcast(@Param('id') id: string, @Body() { active }: ShownDto) {
    return this.broadcasts.show(id, active);
  }
  @Delete('broadcasts/:id')
  @HttpCode(204)
  removeBroadcast(@Param('id') id: string) {
    return this.broadcasts.remove(id);
  }

  @Get('settings')
  settings() {
    return this.overview.settings();
  }
  @Put('settings')
  saveSettings(@Body() body: SettingsDto) {
    return this.overview.saveSettings(body);
  }
}
