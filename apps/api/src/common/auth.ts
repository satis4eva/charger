import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '@prisma/client';
import { env } from '../config';

export interface AuthUser {
  id: string;
  roles: Role[];
}

export const IS_PUBLIC = 'isPublic';
/** Route needs no sign-in. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES = 'roles';
/** Route needs one of these roles (ADMIN always passes). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

/** Global guard: every route needs a valid access token unless marked @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    if (ctx.getType() !== 'http') return true; // WebSockets authenticate on connect (ChatGateway)
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (token) {
      try {
        const payload = this.jwt.verify<{ sub: string; roles: Role[] }>(token, { secret: env().JWT_ACCESS_SECRET });
        req.user = { id: payload.sub, roles: payload.roles } satisfies AuthUser;
      } catch {
        if (!isPublic) throw new UnauthorizedException('Your session has expired. Please sign in again.');
      }
    }
    if (isPublic) return true;
    if (!req.user) throw new UnauthorizedException('Please sign in.');

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (roles?.length) {
      const userRoles: Role[] = req.user.roles;
      if (!userRoles.includes('ADMIN') && !roles.some((r) => userRoles.includes(r))) {
        throw new ForbiddenException('You do not have access to this.');
      }
    }
    return true;
  }
}
