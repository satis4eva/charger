import { BadRequestException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createPublicKey, createVerify, randomBytes } from 'node:crypto';
import type { User } from '@prisma/client';
import { env } from '../config';
import { PrismaService } from '../common/prisma.service';
import { normaliseUkPhone, sha256, sixDigitCode } from '../common/util';
import { NotificationsService } from '../notifications/notifications.service';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}

export type PublicUser = Pick<User, 'id' | 'email' | 'phone' | 'firstName' | 'lastName' | 'avatarUrl' | 'roles' | 'kycStatus' | 'payoutsEnabled' | 'phoneVerified'>;

export function toPublicUser(u: User): PublicUser {
  const { id, email, phone, firstName, lastName, avatarUrl, roles, kycStatus, payoutsEnabled, phoneVerified } = u;
  return { id, email, phone, firstName, lastName, avatarUrl, roles, kycStatus, payoutsEnabled, phoneVerified };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly notify: NotificationsService,
  ) {}

  async register(input: { email: string; password: string; firstName: string; lastName: string; phone?: string; referralCode?: string; asHost?: boolean }, device?: string) {
    const email = input.email.toLowerCase().trim();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new BadRequestException('An account with this email already exists. Try signing in.');
    }
    const referrer = input.referralCode ? await this.prisma.user.findUnique({ where: { referralCode: input.referralCode } }) : null;
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash: await argon2.hash(input.password),
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        phone: input.phone ? normaliseUkPhone(input.phone) : undefined,
        roles: input.asHost ? ['DRIVER', 'HOST'] : ['DRIVER'],
        referredById: referrer?.id,
      },
    });
    await this.notify.sendEmail(user.email, 'Welcome to EVShare', `<p>Hi ${user.firstName}, your account is ready.</p>`).catch(() => undefined);
    return this.issue(user, device);
  }

  async login(emailRaw: string, password: string, device?: string) {
    const user = await this.prisma.user.findUnique({ where: { email: emailRaw.toLowerCase().trim() } });
    if (!user?.passwordHash || !(await argon2.verify(user.passwordHash, password))) {
      throw new UnauthorizedException('Email or password is incorrect.');
    }
    this.assertActive(user);
    return this.issue(user, device);
  }

  /** Send a 6-digit code by SMS (sign-in or phone verification). */
  async sendOtp(phoneRaw: string, purpose: 'LOGIN' | 'VERIFY_PHONE') {
    const target = normaliseUkPhone(phoneRaw);
    const recent = await this.prisma.otpCode.count({ where: { target, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } } });
    if (recent >= 3) throw new HttpException('Too many codes requested. Please wait 10 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    const code = sixDigitCode();
    await this.prisma.otpCode.create({ data: { target, purpose, codeHash: sha256(code), expiresAt: new Date(Date.now() + 10 * 60_000) } });
    try {
      await this.notify.sendSms(target, `Your EVShare code is ${code}. It expires in 10 minutes.`);
    } catch {
      throw new HttpException('We couldn’t send a text to that number right now. Check the number, or try again in a few minutes.', HttpStatus.BAD_GATEWAY);
    }
    return { sent: true };
  }

  private async checkOtp(target: string, purpose: string, code: string) {
    const otp = await this.prisma.otpCode.findFirst({ where: { target, purpose, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
    if (!otp || otp.attempts >= 5) throw new UnauthorizedException('That code has expired. Request a new one.');
    if (otp.codeHash !== sha256(code)) {
      await this.prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw new UnauthorizedException('That code is not right.');
    }
    await this.prisma.otpCode.delete({ where: { id: otp.id } });
  }

  async loginWithOtp(phoneRaw: string, code: string, device?: string) {
    const phone = normaliseUkPhone(phoneRaw);
    await this.checkOtp(phone, 'LOGIN', code);
    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) throw new UnauthorizedException('No account uses this phone number. Sign up first.');
    this.assertActive(user);
    await this.prisma.user.update({ where: { id: user.id }, data: { phoneVerified: true } });
    return this.issue(user, device);
  }

  async verifyPhone(userId: string, phoneRaw: string, code: string) {
    const phone = normaliseUkPhone(phoneRaw);
    await this.checkOtp(phone, 'VERIFY_PHONE', code);
    const taken = await this.prisma.user.findFirst({ where: { phone, NOT: { id: userId } } });
    if (taken) throw new BadRequestException('This phone number is used by another account.');
    return toPublicUser(await this.prisma.user.update({ where: { id: userId }, data: { phone, phoneVerified: true } }));
  }

  /** Google and Apple sign-in. The app sends the provider's ID token; we check it and find or create the user. */
  async socialLogin(provider: 'google' | 'apple', idToken: string, names?: { firstName?: string; lastName?: string }, device?: string) {
    const profile = provider === 'google' ? await verifyGoogle(idToken) : await verifyApple(idToken);
    let user = await this.prisma.user.findUnique({ where: { email: profile.email } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: profile.email,
          emailVerified: true,
          firstName: names?.firstName ?? profile.firstName ?? 'EVShare',
          lastName: names?.lastName ?? profile.lastName ?? 'user',
          avatarUrl: profile.picture,
        },
      });
    }
    this.assertActive(user);
    return this.issue(user, device);
  }

  async refresh(refreshToken: string, device?: string) {
    const record = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) }, include: { user: true } });
    if (!record || record.revokedAt || record.expiresAt < new Date()) {
      // A reused (already rotated) token means it may have been stolen: sign that user out everywhere.
      if (record?.revokedAt) await this.prisma.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      throw new UnauthorizedException('Please sign in again.');
    }
    this.assertActive(record.user);
    await this.prisma.refreshToken.update({ where: { id: record.id }, data: { revokedAt: new Date() } });
    return this.issue(record.user, device ?? record.device ?? undefined);
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.updateMany({ where: { tokenHash: sha256(refreshToken), revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  private assertActive(user: User) {
    if (user.deletedAt) throw new UnauthorizedException('This account has been deleted.');
    if (user.suspendedAt) throw new UnauthorizedException('This account is suspended. Contact support.');
  }

  async issue(user: User, device?: string): Promise<Tokens> {
    const e = env();
    const accessToken = await this.jwt.signAsync({ sub: user.id, roles: user.roles }, { secret: e.JWT_ACCESS_SECRET, expiresIn: e.ACCESS_TOKEN_TTL });
    const refreshToken = randomBytes(48).toString('base64url');
    await this.prisma.refreshToken.create({
      data: { userId: user.id, tokenHash: sha256(refreshToken), device, expiresAt: new Date(Date.now() + e.REFRESH_TOKEN_DAYS * 86_400_000) },
    });
    return { accessToken, refreshToken, user: toPublicUser(user) };
  }
}

interface SocialProfile {
  email: string;
  firstName?: string;
  lastName?: string;
  picture?: string;
}

async function verifyGoogle(idToken: string): Promise<SocialProfile> {
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!res.ok) throw new UnauthorizedException('Google sign-in failed.');
  const p = (await res.json()) as any;
  if (p.email_verified !== 'true' && p.email_verified !== true) throw new UnauthorizedException('Your Google email is not verified.');
  return { email: String(p.email).toLowerCase(), firstName: p.given_name, lastName: p.family_name, picture: p.picture };
}

async function verifyApple(idToken: string): Promise<SocialProfile> {
  const [h, p, s] = idToken.split('.');
  if (!h || !p || !s) throw new UnauthorizedException('Apple sign-in failed.');
  const header = JSON.parse(Buffer.from(h, 'base64url').toString());
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
  const keys = ((await (await fetch('https://appleid.apple.com/auth/keys')).json()) as any).keys as any[];
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new UnauthorizedException('Apple sign-in failed.');
  const ok = createVerify('RSA-SHA256').update(`${h}.${p}`).verify(createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'));
  if (!ok || payload.iss !== 'https://appleid.apple.com' || payload.exp * 1000 < Date.now() || !payload.email) {
    throw new UnauthorizedException('Apple sign-in failed.');
  }
  return { email: String(payload.email).toLowerCase() };
}
