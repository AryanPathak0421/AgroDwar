import { randomBytes } from 'node:crypto';
import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService, hashToken, SESSION_LIFE } from '../auth/auth.service.js';
import type { Vendor } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';

export type VendorRequest = Request & { vendor?: Vendor; sessionId?: string };

/** Vendors log in with the same OTPs as customers, but into an account of their own. */
@Injectable()
export class VendorAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async logIn(mobile: string, code: string) {
    const otp = await this.auth.checkOtp(mobile, code);
    const token = randomBytes(32).toString('base64url');
    const vendor = await this.prisma.$transaction(async tx => {
      await this.auth.useOtp(tx, otp);
      const { vendorCommission } = await tx.settings.findUniqueOrThrow({ where: { id: 1 } });
      const found = await tx.vendor.upsert({
        where: { mobile },
        create: {
          id: `vendor-${randomBytes(5).toString('hex')}`, mobile, name: '', city: '', kinds: [], note: '',
          commission: vendorCommission, position: 0,
        },
        update: {},
      });
      await tx.vendorSession.deleteMany({ where: { vendorId: found.id, expiresAt: { lte: new Date() } } });
      await tx.vendorSession.create({
        data: { vendorId: found.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + SESSION_LIFE) },
      });
      return found;
    });
    return { token, vendor };
  }

  find(token: string) {
    return this.prisma.vendorSession.findFirst({
      where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
      include: { vendor: true },
    });
  }

  async logOut(id: string) {
    await this.prisma.vendorSession.deleteMany({ where: { id } });
  }
}

@Injectable()
export class VendorGuard implements CanActivate {
  constructor(private readonly auth: VendorAuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<VendorRequest>();
    const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1];
    const session = token ? await this.auth.find(token) : null;
    if (!session) {
      throw new UnauthorizedException('Please log in again');
    }
    request.vendor = session.vendor;
    request.sessionId = session.id;
    return true;
  }
}
