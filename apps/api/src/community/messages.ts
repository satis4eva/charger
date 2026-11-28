import { Body, Controller, ForbiddenException, Get, Injectable, Logger, NotFoundException, Param, Post } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConnectedSocket, MessageBody, OnGatewayConnection, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { env } from '../config';
import { CurrentUser, type AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { ZodPipe } from '../common/zod.pipe';
import { NotificationsService } from '../notifications/notifications.service';

/** Phone numbers and emails are hidden in chat so all contact stays in the app. */
export function maskContactDetails(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email hidden]')
    .replace(/(\+44\s?|0)(\d[\s-]?){9,10}/g, '[number hidden]');
}

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotificationsService,
  ) {}

  async participants(bookingId: string, userId: string) {
    const b = await this.prisma.booking.findUnique({ where: { id: bookingId }, include: { charger: { select: { hostId: true, title: true } } } });
    if (!b) throw new NotFoundException('Booking not found.');
    if (b.driverId !== userId && b.charger.hostId !== userId) throw new ForbiddenException('This is not your booking.');
    return { driverId: b.driverId, hostId: b.charger.hostId, title: b.charger.title, otherId: userId === b.driverId ? b.charger.hostId : b.driverId };
  }

  async list(bookingId: string, userId: string) {
    await this.participants(bookingId, userId);
    await this.prisma.message.updateMany({ where: { bookingId, senderId: { not: userId }, readAt: null }, data: { readAt: new Date() } });
    return this.prisma.message.findMany({ where: { bookingId }, orderBy: { createdAt: 'asc' }, take: 500 });
  }

  async send(bookingId: string, userId: string, body: string, attachments: string[] = []) {
    const p = await this.participants(bookingId, userId);
    const msg = await this.prisma.message.create({ data: { bookingId, senderId: userId, body: maskContactDetails(body), attachments } });
    const sender = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { firstName: true } });
    await this.notify.notify(p.otherId, { type: 'NEW_MESSAGE', title: `Message from ${sender.firstName}`, body: msg.body.slice(0, 120), data: { bookingId } });
    return msg;
  }
}

/** Live chat and booking updates over WebSockets (socket.io). Clients connect with ?token=<access token>. */
@SkipThrottle()
@WebSocketGateway({ cors: { origin: true }, namespace: '/live' })
export class ChatGateway implements OnGatewayConnection {
  @WebSocketServer() server: Server;
  private readonly log = new Logger('Live');

  constructor(
    private readonly jwt: JwtService,
    private readonly messages: MessagesService,
  ) {}

  handleConnection(client: Socket) {
    try {
      const token = String(client.handshake.auth?.token ?? client.handshake.query.token ?? '');
      const payload = this.jwt.verify<{ sub: string }>(token, { secret: env().JWT_ACCESS_SECRET });
      client.data.userId = payload.sub;
      client.join(`user:${payload.sub}`);
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage('join')
  async join(@ConnectedSocket() client: Socket, @MessageBody() bookingId: string) {
    await this.messages.participants(bookingId, client.data.userId);
    client.join(`booking:${bookingId}`);
    return { ok: true };
  }

  /** Push a booking change to both people (used by services after status changes). */
  bookingChanged(bookingId: string, status: string) {
    this.server.to(`booking:${bookingId}`).emit('booking', { bookingId, status });
  }
}

const sendSchema = z.object({ body: z.string().min(1).max(2000), attachments: z.array(z.string().url()).max(4).optional() });

@ApiTags('messages')
@Controller('bookings/:id/messages')
export class MessagesController {
  constructor(
    private readonly messages: MessagesService,
    private readonly gateway: ChatGateway,
  ) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.messages.list(id, u.id);
  }

  @Post()
  async send(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(sendSchema)) b: z.infer<typeof sendSchema>) {
    const msg = await this.messages.send(id, u.id, b.body, b.attachments);
    this.gateway.server.to(`booking:${id}`).emit('message', msg);
    return msg;
  }
}
