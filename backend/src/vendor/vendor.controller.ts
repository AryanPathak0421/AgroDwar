import {
  Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Req, Res, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { QuoteDto, VisitDto } from '../admin/admin.dto.js';
import { VerifyOtpDto } from '../auth/auth.dto.js';
import { Public } from '../auth/auth.guard.js';
import { numberOf } from '../bookings/bookings.service.js';
import { config } from '../config.js';
import { PRIVATE } from '../photos.js';
import { VendorAuthService, VendorGuard, type VendorRequest } from './vendor-auth.service.js';
import { VendorJobsService } from './vendor-jobs.service.js';
import {
  AvailableDto, JobPhotosDto, OnlineDto, PayDetailsDto, ProfileDto, RejectDto, VendorStepDto, WithdrawDto,
} from './vendor.dto.js';
import { VendorService } from './vendor.service.js';

/** `Public` means no customer login; VendorGuard asks for a vendor instead. */
@ApiTags('Vendor login')
@Public()
@Controller('vendor/login')
export class VendorLoginController {
  constructor(
    private readonly auth: VendorAuthService,
    private readonly vendor: VendorService,
  ) {}

  /** After POST /v1/auth/otp. A new number starts an empty account that can register. */
  @Post()
  @HttpCode(200)
  @Throttle({ default: { limit: config.authPerMinute, ttl: 60_000 } })
  async logIn(@Body() body: VerifyOtpDto) {
    const { token, vendor } = await this.auth.logIn(body.mobile, body.code);
    return { token, state: await this.vendor.state(vendor.id) };
  }
}

/** Every change answers with the whole state of the vendor. */
@ApiTags('Vendor')
@ApiBearerAuth()
@Public()
@UseGuards(VendorGuard)
@Controller('vendor')
export class VendorController {
  constructor(
    private readonly auth: VendorAuthService,
    private readonly vendor: VendorService,
    private readonly jobs: VendorJobsService,
  ) {}

  @Get()
  state(@Req() { vendor }: VendorRequest) {
    return this.vendor.state(vendor!.id);
  }
  @Post('logout')
  @HttpCode(204)
  logOut(@Req() { sessionId }: VendorRequest) {
    return this.auth.logOut(sessionId!);
  }

  @Put('profile')
  async saveProfile(@Req() { vendor }: VendorRequest, @Body() body: ProfileDto) {
    await this.vendor.saveProfile(vendor!, body);
    return this.vendor.state(vendor!.id);
  }
  @Put('pay-details')
  async savePayDetails(@Req() { vendor }: VendorRequest, @Body() body: PayDetailsDto) {
    await this.vendor.savePayDetails(vendor!, body);
    return this.vendor.state(vendor!.id);
  }
  @Put('online')
  async setOnline(@Req() { vendor }: VendorRequest, @Body() { online }: OnlineDto) {
    await this.vendor.setOnline(vendor!, online);
    return this.vendor.state(vendor!.id);
  }
  @Post('notices/read')
  @HttpCode(200)
  async readNotices(@Req() { vendor }: VendorRequest) {
    await this.vendor.readNotices(vendor!);
    return this.vendor.state(vendor!.id);
  }

  @Post('papers')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  savePaper(@Req() request: VendorRequest) {
    return this.vendor.savePaper(request.body);
  }
  @Get('papers/:name')
  paper(@Req() { vendor }: VendorRequest, @Param('name') name: string, @Res() response: Response) {
    response.sendFile(this.vendor.ownPaper(vendor!, name), { root: PRIVATE, cacheControl: false });
  }
  @Post('photos')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  savePhoto(@Req() request: VendorRequest) {
    return this.vendor.savePhoto(request.body);
  }

  @Post('items/:kind')
  async addItem(@Req() { vendor }: VendorRequest, @Param('kind') kind: string, @Body() body: object) {
    await this.vendor.addItem(vendor!, kind, body);
    return this.vendor.state(vendor!.id);
  }
  @Put('items/:id')
  async changeItem(@Req() { vendor }: VendorRequest, @Param('id') id: string, @Body() body: object) {
    await this.vendor.changeItem(vendor!, id, body);
    return this.vendor.state(vendor!.id);
  }
  @Put('items/:id/available')
  async setAvailable(@Req() { vendor }: VendorRequest, @Param('id') id: string, @Body() { available }: AvailableDto) {
    await this.vendor.setAvailable(vendor!, id, available);
    return this.vendor.state(vendor!.id);
  }
  @Delete('items/:id')
  async removeItem(@Req() { vendor }: VendorRequest, @Param('id') id: string) {
    await this.vendor.removeItem(vendor!, id);
    return this.vendor.state(vendor!.id);
  }

  /* Jobs; the id is such as AD1001. */

  @Post('jobs/:id/accept')
  async accept(@Req() { vendor }: VendorRequest, @Param('id') id: string) {
    await this.jobs.accept(vendor!, numberOf(id));
    return this.vendor.state(vendor!.id);
  }
  @Post('jobs/:id/reject')
  async reject(@Req() { vendor }: VendorRequest, @Param('id') id: string, @Body() { reason }: RejectDto) {
    await this.jobs.reject(vendor!, numberOf(id), reason);
    return this.vendor.state(vendor!.id);
  }
  @Post('jobs/:id/step')
  async step(@Req() { vendor }: VendorRequest, @Param('id') id: string, @Body() body: VendorStepDto) {
    await this.jobs.step(vendor!, numberOf(id), body);
    return this.vendor.state(vendor!.id);
  }
  @Post('jobs/:id/visit')
  async visit(@Req() { vendor }: VendorRequest, @Param('id') id: string, @Body() body: VisitDto) {
    await this.jobs.visit(vendor!, numberOf(id), body);
    return this.vendor.state(vendor!.id);
  }
  @Post('jobs/:id/quote')
  async quote(@Req() { vendor }: VendorRequest, @Param('id') id: string, @Body() body: QuoteDto) {
    await this.jobs.quote(vendor!, numberOf(id), body);
    return this.vendor.state(vendor!.id);
  }
  @Put('jobs/:id/photos')
  async photos(@Req() { vendor }: VendorRequest, @Param('id') id: string, @Body() { photos }: JobPhotosDto) {
    await this.jobs.setPhotos(vendor!, numberOf(id), photos);
    return this.vendor.state(vendor!.id);
  }

  @Post('withdrawals')
  async withdraw(@Req() { vendor }: VendorRequest, @Body() body: WithdrawDto) {
    await this.vendor.withdraw(vendor!, body);
    return this.vendor.state(vendor!.id);
  }
}
