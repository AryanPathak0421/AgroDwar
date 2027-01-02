import { type CallHandler, type ExecutionContext, Injectable, Logger, type NestInterceptor } from '@nestjs/common';
import { mergeMap } from 'rxjs';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import type { AdminRequest } from './admin-auth.service.js';

const SECRET = /password|otp|secret|token/i;
/** What was sent, without passwords and photos, and not too long. */
export function forAudit(body: unknown): Prisma.InputJsonValue {
  if (!body || typeof body !== 'object' || Buffer.isBuffer(body)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(body)
      .filter(([key]) => !SECRET.test(key))
      .map(([key, value]) => {
        const text = JSON.stringify(value) ?? 'null';
        return [key, text.length > 500 ? `${text.slice(0, 500)}...` : value];
      }),
  ) as Prisma.InputJsonObject;
}

/** Writes down every change an admin has made. */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly log = new Logger('Audit');
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<AdminRequest>();
    if (request.method === 'GET') {
      return next.handle();
    }
    const { email, role } = request.admin!;
    const path = String(request.route?.path ?? request.path).replace('/v1/admin/', '');
    const data = {
      by: email, role, action: `${request.method} ${path}`,
      target: Object.values(request.params).join(' ').slice(0, 100), body: forAudit(request.body),
    };
    return next.handle().pipe(
      mergeMap(async (answer: unknown) => {
        // The change is done; it must not look as if it had failed.
        await this.prisma.auditLog.create({ data }).catch((error: Error) =>
          this.log.error(`${data.by} ${data.action} ${data.target}: ${error.message}`));
        return answer;
      }),
    );
  }
}
