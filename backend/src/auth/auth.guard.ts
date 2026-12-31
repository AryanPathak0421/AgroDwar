import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';

type Login = { id: string; userId: string };
type LoggedInRequest = Request & { login?: Login };

const PUBLIC = 'public';
/** Every route needs a login unless it has this mark. */
export const Public = () => SetMetadata(PUBLIC, true);

const loginOf = (context: ExecutionContext) =>
  context.switchToHttp().getRequest<LoggedInRequest>().login!;
export const UserId = createParamDecorator((_: unknown, c: ExecutionContext) => loginOf(c).userId);
export const SessionId = createParamDecorator((_: unknown, c: ExecutionContext) => loginOf(c).id);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (this.reflector.getAllAndOverride(PUBLIC, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const request = context.switchToHttp().getRequest<LoggedInRequest>();
    const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1];
    const login = token ? await this.auth.findSession(token) : null;
    if (!login) {
      throw new UnauthorizedException('Please log in again');
    }
    request.login = login;
    return true;
  }
}
