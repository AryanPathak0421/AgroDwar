import {
  Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../auth/auth.guard.js';
import { PaymentsService } from '../payments/payments.service.js';
import { AdminGuard, type AdminRequest } from './admin-auth.service.js';
import {
  AddAdminDto, AuditDto, CategoryDto, ChangeAdminDto, ChangeCategoryDto, LedgerDto, OffsetDto, RefundDto,
} from './admin-finance.dto.js';
import { AdminFinanceService } from './admin-finance.service.js';
import { AdminTeamService } from './admin-team.service.js';
import { PeriodDto } from './admin.dto.js';
import { AuditInterceptor } from './audit.interceptor.js';
import { Needs } from './roles.js';

@ApiExcludeController()
@Public()
@UseGuards(AdminGuard)
@UseInterceptors(AuditInterceptor)
@Controller('admin')
export class AdminFinanceController {
  constructor(
    private readonly finance: AdminFinanceService,
    private readonly payments: PaymentsService,
    private readonly team: AdminTeamService,
  ) {}

  @Get('categories')
  @Needs('money', 'catalog')
  categories() {
    return this.finance.categories();
  }
  @Post('categories')
  @Needs('money')
  addCategory(@Body() body: CategoryDto) {
    return this.finance.addCategory(body);
  }
  @Put('categories/:id')
  @Needs('money')
  changeCategory(@Param('id', ParseIntPipe) id: number, @Body() body: ChangeCategoryDto, @Req() request: AdminRequest) {
    return this.finance.changeCategory(id, body, request.admin!.email);
  }

  @Get('ledger')
  @Needs('money')
  ledger(@Query() query: LedgerDto) {
    return this.finance.ledger(query);
  }
  @Get('finance-report')
  @Needs('money')
  report(@Query() query: PeriodDto) {
    return this.finance.report(query);
  }
  @Post('vendors/:id/offset')
  @Needs('money')
  offset(@Param('id') id: string, @Body() { amount }: OffsetDto, @Req() request: AdminRequest) {
    return this.finance.offset(id, amount, request.admin!.email);
  }
  /** Through Razorpay; answers with the whole booking. */
  @Post('bookings/:number/refund')
  @Needs('money')
  refund(@Param('number', ParseIntPipe) number: number, @Body() body: RefundDto, @Req() request: AdminRequest) {
    return this.payments.refund(number, body, request.admin!.email);
  }

  /* Without a mark: for the super admin only. */

  @Get('team')
  all() {
    return this.team.all();
  }
  @Post('team')
  add(@Body() body: AddAdminDto) {
    return this.team.add(body);
  }
  @Put('team/:id')
  change(@Param('id') id: string, @Body() body: ChangeAdminDto, @Req() request: AdminRequest) {
    return this.team.change(id, body, request.admin!.email);
  }
  @Get('audit')
  audit(@Query() query: AuditDto) {
    return this.team.audit(query);
  }
}
