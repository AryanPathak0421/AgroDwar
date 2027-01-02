import {
  Body, Controller, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Put, Query, Req, Res, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/auth.guard.js';
import { FILE, PRIVATE } from '../photos.js';
import { AdminGuard, type AdminRequest, allow } from './admin-auth.service.js';
import {
  CommissionDto, DecidedDto, ItemDecisionDto, PayinDto, VendorDecisionDto, VendorsDto, WithdrawalDecisionDto,
} from './admin-vendors.dto.js';
import { AdminVendorsService } from './admin-vendors.service.js';
import { AuditInterceptor } from './audit.interceptor.js';
import { Needs } from './roles.js';

@ApiExcludeController()
@Public()
@UseGuards(AdminGuard)
@UseInterceptors(AuditInterceptor)
@Controller('admin')
export class AdminVendorsController {
  constructor(private readonly vendors: AdminVendorsService) {}

  @Get('vendors')
  @Needs('vendors.see')
  list(@Query() query: VendorsDto) {
    return this.vendors.list(query);
  }
  @Get('vendors/:id')
  @Needs('vendors.see')
  one(@Param('id') id: string, @Req() { admin }: AdminRequest) {
    return this.vendors.one(id, admin!.areas);
  }
  @Post('vendors/:id/decision')
  @Needs('vendors')
  @HttpCode(200)
  decide(@Param('id') id: string, @Body() body: VendorDecisionDto, @Req() request: AdminRequest) {
    if (body.specialRate !== undefined) {
      allow(request, 'money');
    }
    return this.vendors.decide(id, body, request.admin!.areas);
  }
  @Put('vendors/:id/commission')
  @Needs('money')
  setCommission(@Param('id') id: string, @Body() { specialRate }: CommissionDto, @Req() { admin }: AdminRequest) {
    return this.vendors.setCommission(id, specialRate, admin!.areas);
  }
  @Post('vendors/:id/payin')
  @Needs('money')
  payin(@Param('id') id: string, @Body() body: PayinDto, @Req() request: AdminRequest) {
    return this.vendors.payin(id, body, request.admin!.email);
  }
  /** Identity papers: never public and never kept by the browser. */
  @Get('papers/:name')
  @Needs('vendors', 'money')
  paper(@Param('name') name: string, @Res() response: Response) {
    if (!FILE.test(name)) {
      throw new NotFoundException('This photo was not found');
    }
    response.setHeader('Cache-Control', 'no-store');
    response.sendFile(name, { root: PRIVATE, cacheControl: false });
  }

  @Get('vendor-items')
  @Needs('vendors')
  items(@Query() query: DecidedDto) {
    return this.vendors.items(query);
  }
  @Post('vendor-items/:id/decision')
  @Needs('vendors')
  @HttpCode(200)
  decideItem(@Param('id') id: string, @Body() body: ItemDecisionDto) {
    return this.vendors.decideItem(id, body);
  }

  @Get('withdrawals')
  @Needs('money')
  withdrawals(@Query() query: DecidedDto) {
    return this.vendors.withdrawals(query);
  }
  @Post('withdrawals/:id/approve')
  @Needs('money')
  @HttpCode(200)
  approveWithdrawal(@Param('id', ParseIntPipe) id: number) {
    return this.vendors.approveWithdrawal(id);
  }
  @Post('withdrawals/:id/decision')
  @Needs('money')
  @HttpCode(200)
  decideWithdrawal(
    @Param('id', ParseIntPipe) id: number, @Body() body: WithdrawalDecisionDto, @Req() request: AdminRequest,
  ) {
    return this.vendors.decideWithdrawal(id, body, request.admin!.email);
  }
}
