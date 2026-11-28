import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Public, Roles, type AuthUser } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { IntegrationsService } from '../integrations/integrations.service';
import { availabilitySchema, blackoutSchema, chargerSchema, pricingSchema, searchSchema, type ChargerInput, type PricingInput, type SearchInput } from './chargers.schemas';
import { ChargersService } from './chargers.service';

@ApiTags('chargers')
@Controller()
export class ChargersController {
  constructor(
    private readonly chargers: ChargersService,
    private readonly integrations: IntegrationsService,
  ) {}

  // ---- Public ----
  @Public()
  @Get('chargers/search')
  search(@Query(new ZodPipe(searchSchema)) q: SearchInput) {
    return this.chargers.search(q);
  }

  @Public()
  @Get('chargers/:id')
  detail(@Param('id') id: string) {
    return this.chargers.publicDetail(id);
  }

  @Public()
  @Get('chargers/:id/busy')
  busy(@Param('id') id: string, @Query('from') from?: string, @Query('to') to?: string) {
    const start = from ? new Date(from) : new Date();
    const end = to ? new Date(to) : new Date(start.getTime() + 14 * 86_400_000);
    return this.chargers.busy(id, start, end);
  }

  @Get('chargers/qr/:token')
  byQr(@Param('token') token: string) {
    return this.chargers.byQr(token);
  }

  @Public()
  @Get('lookup/postcode/:postcode')
  postcode(@Param('postcode') postcode: string) {
    return this.integrations.postcode(postcode);
  }

  @Public()
  @Get('tools/rate-calculator')
  rate(@Query(new ZodPipe(z.object({ tariffPencePerKwh: z.coerce.number().min(1).max(100), marginPencePerKwh: z.coerce.number().min(0).max(50).optional() }))) q: { tariffPencePerKwh: number; marginPencePerKwh?: number }) {
    return this.chargers.suggestPrice(q);
  }

  // ---- Host ----
  @Roles('HOST')
  @Get('host/chargers')
  mine(@CurrentUser() u: AuthUser) {
    return this.chargers.listMine(u.id);
  }

  @Roles('HOST')
  @Post('host/chargers')
  create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(chargerSchema)) b: ChargerInput) {
    return this.chargers.create(u.id, b);
  }

  @Roles('HOST')
  @Get('host/chargers/:id')
  own(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.chargers.ownCharger(u.id, id);
  }

  @Roles('HOST')
  @Patch('host/chargers/:id')
  update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(chargerSchema.partial())) b: Partial<ChargerInput>) {
    return this.chargers.update(u.id, id, b);
  }

  @Roles('HOST')
  @Put('host/chargers/:id/pricing')
  pricing(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(pricingSchema)) b: PricingInput) {
    return this.chargers.setPricing(u.id, id, b);
  }

  @Roles('HOST')
  @Put('host/chargers/:id/availability')
  availability(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(availabilitySchema)) b: z.infer<typeof availabilitySchema>) {
    return this.chargers.setAvailability(u.id, id, b.rules);
  }

  @Roles('HOST')
  @Post('host/chargers/:id/blackouts')
  blackout(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(blackoutSchema)) b: z.infer<typeof blackoutSchema>) {
    return this.chargers.addBlackout(u.id, id, b);
  }

  @Roles('HOST')
  @Post('host/chargers/:id/publish')
  publish(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.chargers.publish(u.id, id);
  }

  @Roles('HOST')
  @Post('host/chargers/:id/pause')
  pause(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.chargers.pause(u.id, id);
  }
}
