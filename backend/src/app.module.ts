import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminAuthService } from './admin/admin-auth.service.js';
import { AdminBookingsService } from './admin/admin-bookings.service.js';
import { AdminBroadcastsService } from './admin/admin-broadcasts.service.js';
import { AdminCatalogService } from './admin/admin-catalog.service.js';
import { AdminFinanceController } from './admin/admin-finance.controller.js';
import { AdminFinanceService } from './admin/admin-finance.service.js';
import { AdminOverviewService } from './admin/admin-overview.service.js';
import { AdminSubscriptionsService } from './admin/admin-subscriptions.service.js';
import { AdminTeamService } from './admin/admin-team.service.js';
import { AdminController, AdminLoginController } from './admin/admin.controller.js';
import { AdminVendorsController } from './admin/admin-vendors.controller.js';
import { AdminVendorsService } from './admin/admin-vendors.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { SmsService } from './auth/sms.service.js';
import { BookingsController } from './bookings/bookings.controller.js';
import { BookingsService } from './bookings/bookings.service.js';
import { CatalogController } from './catalog/catalog.controller.js';
import { CatalogService } from './catalog/catalog.service.js';
import { HealthController } from './health.controller.js';
import { MapsController } from './maps/maps.controller.js';
import { MapsService } from './maps/maps.service.js';
import { MeController } from './me/me.controller.js';
import { MeService } from './me/me.service.js';
import { PaymentsController, WebhookController } from './payments/payments.controller.js';
import { PaymentsService } from './payments/payments.service.js';
import { PrismaService } from './prisma.service.js';
import { VendorAuthService } from './vendor/vendor-auth.service.js';
import { VendorJobsService } from './vendor/vendor-jobs.service.js';
import { VendorController, VendorLoginController } from './vendor/vendor.controller.js';
import { VendorService } from './vendor/vendor.service.js';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ limit: 300, ttl: 60_000 }],
      errorMessage: 'Too many requests. Please wait a minute',
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    MeController,
    MapsController,
    BookingsController,
    PaymentsController,
    WebhookController,
    CatalogController,
    AdminLoginController,
    AdminController,
    AdminVendorsController,
    AdminFinanceController,
    VendorLoginController,
    VendorController,
  ],
  providers: [
    PrismaService,
    SmsService,
    AuthService,
    MeService,
    MapsService,
    BookingsService,
    PaymentsService,
    CatalogService,
    AdminAuthService,
    AdminCatalogService,
    AdminBookingsService,
    AdminOverviewService,
    AdminSubscriptionsService,
    AdminBroadcastsService,
    AdminVendorsService,
    AdminFinanceService,
    AdminTeamService,
    VendorAuthService,
    VendorJobsService,
    VendorService,
    // In this order: the request limit comes before the login check.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
