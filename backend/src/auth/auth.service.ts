import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { config, TESTER_CODE } from '../config.js';
import type { OtpCode, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import { MeService } from '../me/me.service.js';
import { SmsService } from './sms.service.js';

const SECOND = 1000;
const HOUR = 3600 * SECOND;
const CODE_LIFE = 5 * 60 * SECOND;
const RESEND_AFTER = 30 * SECOND;
const CODES_PER_HOUR = 5;
const TRIES_PER_CODE = 5;
export const SESSION_LIFE = 90 * 24 * HOUR;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const hashCode = (mobile: string, code: string) =>
  createHmac('sha256', config.otpSecret).update(`${mobile}:${code}`).digest('hex');
const usable = () => ({ usedAt: null, expiresAt: { gt: new Date() } });
const tooMany = (message: string) => new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsService,
    private readonly me: MeService,
  ) {}

  async sendOtp(mobile: string) {
    const fixed = config.otpTestCode ?? (config.otpTesters.includes(mobile) ? TESTER_CODE : null);
    const code = fixed ?? String(randomInt(10_000)).padStart(4, '0');
    const row = await this.prisma.$transaction(async tx => {
      // One request at a time per number, so the limits below cannot be raced.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${mobile}, 0))`;
      const now = Date.now();
      const recent = await tx.otpCode.findMany({
        where: { mobile, createdAt: { gt: new Date(now - HOUR) } },
        orderBy: { createdAt: 'desc' },
      });
      if (recent[0] && now - recent[0].createdAt.getTime() < RESEND_AFTER) {
        throw tooMany('Please wait 30 seconds before asking for a new OTP');
      }
      if (recent.length >= CODES_PER_HOUR) {
        throw tooMany('Too many OTPs. Please try again after an hour');
      }
      // Older rows have no more use.
      await tx.otpCode.deleteMany({ where: { mobile, createdAt: { lte: new Date(now - HOUR) } } });
      return tx.otpCode.create({
        data: {
          mobile,
          codeHash: hashCode(mobile, code),
          createdAt: new Date(now),
          expiresAt: new Date(now + CODE_LIFE),
        },
      });
    });
    try {
      await this.sms.sendOtp(mobile, code);
    } catch (error) {
      await this.prisma.otpCode.delete({ where: { id: row.id } });
      if (error instanceof HttpException) {
        throw error;
      }
      this.logger.error('Could not send the OTP', error);
      throw new ServiceUnavailableException('Could not send the OTP. Please try again');
    }
    return { resendInSeconds: RESEND_AFTER / SECOND, expiresInSeconds: CODE_LIFE / SECOND };
  }

  /** Throws unless this is the newest code of the number. Use it up with `useOtp`. */
  async checkOtp(mobile: string, code: string) {
    // Only the newest code counts.
    const row = await this.prisma.otpCode.findFirst({
      where: { mobile },
      orderBy: { createdAt: 'desc' },
    });
    // The try is counted before the code is compared, so parallel guesses do not get extra tries.
    const counted = row
      ? await this.prisma.otpCode.updateMany({
          where: { id: row.id, attempts: { lt: TRIES_PER_CODE }, ...usable() },
          data: { attempts: { increment: 1 } },
        })
      : { count: 0 };
    if (!row || counted.count === 0) {
      throw new UnauthorizedException('This OTP has expired. Please ask for a new one');
    }
    if (!timingSafeEqual(Buffer.from(hashCode(mobile, code)), Buffer.from(row.codeHash))) {
      throw new UnauthorizedException('Wrong OTP. Please check and try again');
    }
    return row;
  }

  /** A code opens one login only. */
  async useOtp(tx: Prisma.TransactionClient, { id }: OtpCode) {
    const used = await tx.otpCode.updateMany({ where: { id, ...usable() }, data: { usedAt: new Date() } });
    if (used.count === 0) {
      throw new UnauthorizedException('This OTP is already used. Please ask for a new one');
    }
  }

  async verifyOtp(mobile: string, code: string) {
    const otp = await this.checkOtp(mobile, code);
    const token = randomBytes(32).toString('base64url');
    const userId = await this.prisma.$transaction(async tx => {
      await this.useOtp(tx, otp);
      const found = await tx.user.upsert({ where: { mobile }, create: { mobile }, update: {} });
      await tx.session.deleteMany({ where: { userId: found.id, expiresAt: { lte: new Date() } } });
      await tx.session.create({
        data: {
          userId: found.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + SESSION_LIFE),
        },
      });
      return found.id;
    });
    // Without a name the app shows the profile page next.
    return { token, me: await this.me.get(userId) };
  }

  findSession(token: string) {
    return this.prisma.session.findFirst({
      where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
      select: { id: true, userId: true },
    });
  }

  async logOut(sessionId: string) {
    await this.prisma.session.deleteMany({ where: { id: sessionId } });
  }
}
