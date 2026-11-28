import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { BOOKING_MODES } from '@charger/core';
import { CurrentUser, Public, Roles, type AuthUser } from '../common/auth';
import { normaliseUkPhone } from '../common/util';
import { ZodPipe } from '../common/zod.pipe';
import { BookingsService } from './bookings.service';

const quoteSchema = z
  .object({
    chargerId: z.string(),
    vehicleId: z.string(),
    start: z.coerce.date(),
    end: z.coerce.date(),
    startPercent: z.number().int().min(0).max(100).optional(),
  })
  .refine((q) => q.end > q.start, { message: 'The end must be after the start', path: ['end'] });

const createSchema = z
  .object({
    chargerId: z.string(),
    vehicleId: z.string(),
    start: z.coerce.date(),
    end: z.coerce.date(),
    startPercent: z.number().int().min(0).max(100).optional(),
    mode: z.enum(BOOKING_MODES).default('DESTINATION'),
    note: z.string().max(500).optional(),
  })
  .refine((q) => q.end > q.start, { message: 'The end must be after the start', path: ['end'] });

const planSchema = z.object({
  chargerId: z.string(),
  vehicleId: z.string(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  durationMinutes: z.number().int().min(30).max(1440),
  activeFrom: z.coerce.date(),
});

const reasonSchema = z.object({ reason: z.string().max(300).optional() });

@ApiTags('bookings')
@Controller()
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post('bookings/quote')
  @HttpCode(200)
  async quote(@CurrentUser() u: AuthUser, @Body(new ZodPipe(quoteSchema)) b: z.infer<typeof quoteSchema>) {
    const q = await this.bookings.quote(u.id, b);
    const { charger, vehicle, ...rest } = q;
    return { ...rest, chargerId: charger.id, vehicleId: vehicle.id };
  }

  @Post('bookings')
  create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(createSchema)) b: z.infer<typeof createSchema>) {
    return this.bookings.create(u.id, b);
  }

  @Get('bookings')
  mine(@CurrentUser() u: AuthUser, @Query('scope') scope: 'upcoming' | 'past' = 'upcoming') {
    return this.bookings.listForDriver(u.id, scope === 'past' ? 'past' : 'upcoming');
  }

  @Get('bookings/:id')
  detail(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.bookings.detail(u.id, id);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(reasonSchema)) b: z.infer<typeof reasonSchema>) {
    return this.bookings.cancel(u.id, id, b.reason);
  }

  // ---- Host ----
  @Roles('HOST')
  @Get('host/bookings')
  hostList(@CurrentUser() u: AuthUser, @Query('scope') scope: 'requests' | 'upcoming' | 'past' = 'requests') {
    return this.bookings.listForHost(u.id, ['requests', 'upcoming', 'past'].includes(scope) ? scope : 'requests');
  }

  @Roles('HOST')
  @Post('host/bookings/:id/approve')
  @HttpCode(200)
  approve(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.bookings.approve(u.id, id);
  }

  @Roles('HOST')
  @Post('host/bookings/:id/decline')
  @HttpCode(200)
  decline(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(reasonSchema)) b: z.infer<typeof reasonSchema>) {
    return this.bookings.decline(u.id, id, b.reason);
  }

  // ---- Regular (neighbour) bookings ----
  @Post('plans')
  createPlan(@CurrentUser() u: AuthUser, @Body(new ZodPipe(planSchema)) b: z.infer<typeof planSchema>) {
    return this.bookings.createPlan(u.id, b);
  }

  @Roles('HOST')
  @Post('host/plans/:id/approve')
  @HttpCode(200)
  approvePlan(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.bookings.approvePlan(u.id, id);
  }

  @Post('plans/:id/cancel')
  @HttpCode(200)
  cancelPlan(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.bookings.cancelPlan(u.id, id);
  }

  // ---- SMS replies from hosts (Twilio inbound webhook, form-encoded) ----
  @Public()
  @Post('webhooks/sms')
  @HttpCode(200)
  async sms(@Body() body: Record<string, string>, @Headers('x-twilio-signature') signature?: string) {
    if (!validTwilioSignature(body, signature)) throw new ForbiddenException('Bad signature');
    const reply = await this.bookings.answerBySms(normaliseUkPhone(body.From ?? ''), body.Body ?? '');
    return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${reply.replace(/[<>&]/g, '')}</Message></Response>`;
  }
}

/** Twilio signs each webhook: base64(HMAC-SHA1(authToken, url + sorted key/value pairs)). */
function validTwilioSignature(params: Record<string, string>, signature?: string): boolean {
  const e = env();
  if (!e.TWILIO_AUTH_TOKEN) return e.NODE_ENV !== 'production'; // local testing without Twilio
  if (!signature) return false;
  const url = `${e.PUBLIC_API_URL}/webhooks/sms`;
  const data = Object.keys(params).sort().reduce((acc, k) => acc + k + params[k], url);
  const expected = createHmac('sha1', e.TWILIO_AUTH_TOKEN).update(data).digest('base64');
  return expected.length === signature.length && timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}
