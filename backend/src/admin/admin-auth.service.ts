import { createHash, randomBytes } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PrismaService } from '../prisma.service.js';
import { hashPassword, isPassword } from './password.js';
import { type Area, areasOf, NEEDS } from './roles.js';

export const COOKIE = 'agrodwar_admin';
export const SESSION_LIFE = 12 * 3600 * 1000;
const TRIES = 10;
const LOCK = 15 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
/** Compared with when the email is unknown, so both cases take as long. */
const nobody = hashPassword(randomBytes(16).toString('hex'));

export const cookieOf = (request: Request) =>
  new RegExp(`(?:^|; )${COOKIE}=([\\w-]+)`).exec(request.headers.cookie ?? '')?.[1];

@Injectable()
export class AdminAuthService {
  constructor(private readonly prisma: PrismaService) {}

  async logIn(email: string, password: string) {
    const admin = await this.prisma.admin.findUnique({ where: { email: email.toLowerCase() } });
    if (admin?.lockedUntil && admin.lockedUntil > new Date()) {
      throw new HttpException('Too many wrong tries. Please wait 15 minutes', 429);
    }
    const right = await isPassword(password, admin?.passwordHash ?? (await nobody));
    if (!admin?.active || !right) {
      if (admin && !right) {
        const { wrongTries } = await this.prisma.admin.update({
          where: { id: admin.id },
          data: { wrongTries: { increment: 1 } },
        });
        if (wrongTries >= TRIES) {
          await this.prisma.admin.update({
            where: { id: admin.id },
            data: { wrongTries: 0, lockedUntil: new Date(Date.now() + LOCK) },
          });
        }
      }
      throw new UnauthorizedException('Wrong email or password');
    }
    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction([
      this.prisma.admin.update({
        where: { id: admin.id },
        data: { wrongTries: 0, lockedUntil: null },
      }),
      this.prisma.adminSession.deleteMany({ where: { expiresAt: { lte: new Date() } } }),
      this.prisma.adminSession.create({
        data: {
          adminId: admin.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + SESSION_LIFE),
        },
      }),
    ]);
    await this.prisma.auditLog.create({ data: { by: admin.email, role: admin.role, action: 'Logged in', target: '', body: {} } });
    return { token, email: admin.email, role: admin.role, areas: areasOf(admin.role) };
  }

  async find(token: string) {
    const session = await this.prisma.adminSession.findFirst({
      where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() }, admin: { active: true } },
      select: { admin: { select: { email: true, role: true } } },
    });
    return session && { ...session.admin, areas: areasOf(session.admin.role) };
  }

  async logOut(token: string) {
    await this.prisma.adminSession.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
}

export type AdminRequest = Request & { admin?: { email: string; role: string; areas: readonly Area[] } };
export function allow(request: AdminRequest, ...areas: Area[]) {
  if (!areas.some(area => request.admin!.areas.includes(area))) {
    throw new ForbiddenException('Your role may not do this. Ask the super admin');
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AdminRequest>();
    // The cookie is sent by the browser on its own, so changes must come from our own page.
    const site = request.headers['sec-fetch-site'];
    if (request.method !== 'GET' && site && site !== 'same-origin') {
      throw new ForbiddenException('This page may not change anything here');
    }
    const token = cookieOf(request);
    const admin = token ? await this.auth.find(token) : null;
    if (!admin) {
      throw new UnauthorizedException('Please log in again');
    }
    request.admin = admin;
    const needs = this.reflector.get<Area[] | undefined>(NEEDS, context.getHandler()) ?? ['admins'];
    if (needs.length) {
      allow(request, ...needs);
    }
    return true;
  }
}
