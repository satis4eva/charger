import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { CurrentUser, Public, type AuthUser } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { AuthService } from './auth.service';

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Use at least 8 characters'),
  firstName: z.string().min(1).max(60),
  lastName: z.string().min(1).max(60),
  phone: z.string().optional(),
  referralCode: z.string().optional(),
  asHost: z.boolean().optional(),
});
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const phoneSchema = z.object({ phone: z.string().min(10) });
const otpSchema = z.object({ phone: z.string().min(10), code: z.string().length(6) });
const socialSchema = z.object({
  provider: z.enum(['google', 'apple']),
  idToken: z.string().min(20),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
});
const refreshSchema = z.object({ refreshToken: z.string().min(20) });

@ApiTags('auth')
@Controller('auth')
@Throttle({ default: { limit: 10, ttl: 60_000 } })
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  register(@Body(new ZodPipe(registerSchema)) b: z.infer<typeof registerSchema>, @Headers('user-agent') ua?: string) {
    return this.auth.register(b, ua);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodPipe(loginSchema)) b: z.infer<typeof loginSchema>, @Headers('user-agent') ua?: string) {
    return this.auth.login(b.email, b.password, ua);
  }

  @Public()
  @Post('otp/send')
  @HttpCode(200)
  sendOtp(@Body(new ZodPipe(phoneSchema)) b: z.infer<typeof phoneSchema>) {
    return this.auth.sendOtp(b.phone, 'LOGIN');
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(200)
  verifyOtp(@Body(new ZodPipe(otpSchema)) b: z.infer<typeof otpSchema>, @Headers('user-agent') ua?: string) {
    return this.auth.loginWithOtp(b.phone, b.code, ua);
  }

  @Public()
  @Post('social')
  @HttpCode(200)
  social(@Body(new ZodPipe(socialSchema)) b: z.infer<typeof socialSchema>, @Headers('user-agent') ua?: string) {
    return this.auth.socialLogin(b.provider, b.idToken, { firstName: b.firstName, lastName: b.lastName }, ua);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body(new ZodPipe(refreshSchema)) b: z.infer<typeof refreshSchema>, @Headers('user-agent') ua?: string) {
    return this.auth.refresh(b.refreshToken, ua);
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Body(new ZodPipe(refreshSchema)) b: z.infer<typeof refreshSchema>) {
    return this.auth.logout(b.refreshToken);
  }

  @Post('phone/send')
  @HttpCode(200)
  sendPhoneCode(@Body(new ZodPipe(phoneSchema)) b: z.infer<typeof phoneSchema>) {
    return this.auth.sendOtp(b.phone, 'VERIFY_PHONE');
  }

  @Post('phone/verify')
  @HttpCode(200)
  verifyPhone(@CurrentUser() u: AuthUser, @Body(new ZodPipe(otpSchema)) b: z.infer<typeof otpSchema>) {
    return this.auth.verifyPhone(u.id, b.phone, b.code);
  }
}
