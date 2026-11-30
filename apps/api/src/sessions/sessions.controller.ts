import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { SessionsService } from './sessions.service';

const checkInSchema = z
  .object({ lat: z.number().optional(), lng: z.number().optional(), accuracyM: z.number().min(0).optional(), qrToken: z.string().optional() })
  .refine((b) => b.qrToken || (b.lat !== undefined && b.lng !== undefined), 'Send your location or scan the QR code');
const startSchema = z.object({ photoUrl: z.string().url().optional(), percent: z.number().int().min(0).max(100).optional() });
const endSchema = z.object({ photoUrl: z.string().url().optional(), percent: z.number().int().min(0).max(100).optional() });

@ApiTags('sessions')
@Controller('bookings/:id/session')
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Post('check-in')
  @HttpCode(200)
  checkIn(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(checkInSchema)) b: z.infer<typeof checkInSchema>) {
    return this.sessions.checkIn(u.id, id, b);
  }

  @Post('start')
  @HttpCode(200)
  start(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(startSchema)) b: z.infer<typeof startSchema>) {
    return this.sessions.start(u.id, id, b);
  }

  @Post('end')
  @HttpCode(200)
  end(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(endSchema)) b: z.infer<typeof endSchema>) {
    return this.sessions.end(u.id, id, b);
  }
}
