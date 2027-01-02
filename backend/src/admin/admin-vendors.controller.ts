import {
  Body, Controller, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Put, Query, Req, Res, UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/auth.guard.js';
import { FILE, PRIVATE } from '../photos.js';
import { AdminGuard, type AdminRequest } from './admin-auth.service.js';
import {
  CommissionDto, DecidedDto, ItemDecisionDto, PayinDto, VendorDecisionDto, VendorsDto, WithdrawalDecisionDto,
} from './admin-vendors.dto.js';
import { AdminVendorsService } from './admin-vendors.service.js';

@ApiExcludeController()
@Public()
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminVendorsController {
  constructor(private readonly vendors: AdminVendorsService) {}

  @Get('vendors')
  list(@Query() query: VendorsDto) {
    return this.vendors.list(query);
  }
  @Get('vendors/:id')
  one(@Param('id') id: string) {
    return this.vendors.one(id);
  }
  @Post('vendors/:id/decision')
  @HttpCode(200)
  decide(@Param('id') id: string, @Body() body: VendorDecisionDto) {
    return this.vendors.decide(id, body);
  }
  @Put('vendors/:id/commission')
  setCommission(@Param('id') id: string, @Body() { commission }: CommissionDto) {
    return this.vendors.setCommission(id, commission);
  }
  @Post('vendors/:id/payin')
  payin(@Param('id') id: string, @Body() body: PayinDto, @Req() request: AdminRequest) {
    return this.vendors.payin(id, body, request.admin!.email);
  }
  /** Identity papers: never public and never kept by the browser. */
  @Get('papers/:name')
  paper(@Param('name') name: string, @Res() response: Response) {
    if (!FILE.test(name)) {
      throw new NotFoundException('This photo was not found');
    }
    response.setHeader('Cache-Control', 'no-store');
    response.sendFile(name, { root: PRIVATE, cacheControl: false });
  }

  @Get('vendor-items')
  items(@Query() query: DecidedDto) {
    return this.vendors.items(query);
  }
  @Post('vendor-items/:id/decision')
  @HttpCode(200)
  decideItem(@Param('id') id: string, @Body() body: ItemDecisionDto) {
    return this.vendors.decideItem(id, body);
  }

  @Get('withdrawals')
  withdrawals(@Query() query: DecidedDto) {
    return this.vendors.withdrawals(query);
  }
  @Post('withdrawals/:id/decision')
  @HttpCode(200)
  decideWithdrawal(
    @Param('id', ParseIntPipe) id: number, @Body() body: WithdrawalDecisionDto, @Req() request: AdminRequest,
  ) {
    return this.vendors.decideWithdrawal(id, body, request.admin!.email);
  }
}
