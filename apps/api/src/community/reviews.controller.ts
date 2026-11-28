import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Public, type AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod.pipe';
import { NotificationsService } from '../notifications/notifications.service';

const reviewSchema = z.object({
  stars: z.number().int().min(1).max(5),
  tags: z.array(z.string().max(30)).max(6).default([]),
  text: z.string().max(1000).optional(),
});

/** Listings are hidden for review when the average falls below this after enough reviews. */
const MIN_RATING = 3.5;
const MIN_REVIEWS_FOR_HIDE = 5;

export const REVIEW_TAGS = {
  host: ['Easy to find', 'Clear instructions', 'Friendly host', 'Charger worked well', 'Good value', 'Safe parking'],
  driver: ['On time', 'Left on time', 'Polite', 'Followed house rules', 'Good communication'],
};

@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotificationsService,
  ) {}

  @Public()
  @Get('reviews/tags')
  tags() {
    return REVIEW_TAGS;
  }

  @Public()
  @Get('users/:id/reviews')
  forUser(@Param('id') id: string) {
    return this.prisma.review.findMany({
      where: { subjectId: id, hidden: false },
      include: { author: { select: { firstName: true, avatarUrl: true } } },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }

  @Post('bookings/:id/review')
  async review(@CurrentUser() u: AuthUser, @Param('id') bookingId: string, @Body(new ZodPipe(reviewSchema)) b: z.infer<typeof reviewSchema>) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId }, include: { charger: true } });
    if (!booking) throw new BadRequestException('Booking not found.');
    const isDriver = booking.driverId === u.id;
    const isHost = booking.charger.hostId === u.id;
    if (!isDriver && !isHost) throw new ForbiddenException('This is not your booking.');
    if (!['COMPLETED', 'SETTLED', 'DISPUTED'].includes(booking.status)) throw new BadRequestException('You can review once the session is finished.');
    const subjectId = isDriver ? booking.charger.hostId : booking.driverId;

    const review = await this.prisma.review.create({
      data: { bookingId, authorId: u.id, subjectId, chargerId: isDriver ? booking.chargerId : null, stars: b.stars, tags: b.tags, text: b.text },
    });

    // Keep averages up to date.
    const userAgg = await this.prisma.review.aggregate({ where: { subjectId, hidden: false }, _avg: { stars: true }, _count: true });
    await this.prisma.user.update({ where: { id: subjectId }, data: { ratingAvg: userAgg._avg.stars, ratingCount: userAgg._count } });
    if (isDriver) {
      const agg = await this.prisma.review.aggregate({ where: { chargerId: booking.chargerId, hidden: false }, _avg: { stars: true }, _count: true });
      const avg = agg._avg.stars ?? 5;
      await this.prisma.charger.update({ where: { id: booking.chargerId }, data: { ratingAvg: agg._avg.stars, ratingCount: agg._count } });
      if (agg._count >= MIN_REVIEWS_FOR_HIDE && avg < MIN_RATING && booking.charger.status === 'LIVE') {
        await this.prisma.charger.update({ where: { id: booking.chargerId }, data: { status: 'SUSPENDED' } });
        await this.prisma.auditLog.create({ data: { action: 'CHARGER_AUTO_SUSPENDED', target: booking.chargerId, data: { avg, count: agg._count } } });
        await this.notify.notify(booking.charger.hostId, {
          type: 'LISTING_SUSPENDED',
          title: 'Your listing is paused for review',
          body: `Recent ratings for ${booking.charger.title} are below ${MIN_RATING}. Our team will be in touch.`,
          channels: ['push', 'email'],
        });
      }
    }
    await this.notify.notify(subjectId, { type: 'NEW_REVIEW', title: 'You have a new review', body: `${'★'.repeat(b.stars)}${b.text ? ` “${b.text.slice(0, 80)}”` : ''}`, data: { bookingId } });
    return review;
  }
}
