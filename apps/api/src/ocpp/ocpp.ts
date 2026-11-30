import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { Controller, Delete, Get, HttpCode, Injectable, Logger, NotFoundException, type OnModuleDestroy, Param, Post } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ApiTags } from '@nestjs/swagger';
import { WebSocket, WebSocketServer } from 'ws';
import { CurrentUser, Roles, type AuthUser } from '../common/auth';
import { PrismaService } from '../common/prisma.service';
import { env } from '../config';

/**
 * OCPP 1.6J central system: smart chargers connect to wss://<api>/ocpp/<identity> with HTTP Basic
 * auth (identity + password, OCPP security profile 1 over TLS). Meter readings give exact kWh for
 * bookings, and EVShare can start and stop charging remotely. The host's own charging is never
 * blocked: every start is accepted, and only transactions during an active booking are billed.
 */

const PATH = '/ocpp/';
const ONLINE_MS = 10 * 60_000; // seen within 10 minutes = online
const HEARTBEAT_S = 300;
const CALL_TIMEOUT_MS = 30_000;

type Call = [2, string, string, Record<string, unknown>];
type Pending = { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void; timer: NodeJS.Timeout };
type Conn = { ws: WebSocket; chargerId: string; pending: Map<string, Pending> };

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** Energy (Wh) and power (W) from an OCPP MeterValues sampledValue list. */
export function readMeter(sampledValue: Array<{ value: string; measurand?: string; unit?: string; phase?: string }> = []) {
  let wh: number | undefined;
  let w: number | undefined;
  for (const v of sampledValue) {
    const n = Number(v.value);
    if (!Number.isFinite(n) || v.phase) continue; // totals only, not per phase
    const m = v.measurand ?? 'Energy.Active.Import.Register';
    if (m === 'Energy.Active.Import.Register') wh = v.unit === 'kWh' ? n * 1000 : n;
    if (m === 'Power.Active.Import') w = v.unit === 'kW' ? n * 1000 : n;
  }
  return { wh: wh === undefined ? undefined : Math.round(wh), w };
}

export const isOnline = (lastSeen: Date | null | undefined) => !!lastSeen && Date.now() - lastSeen.getTime() < ONLINE_MS;

@Injectable()
export class OcppService implements OnModuleDestroy {
  private readonly log = new Logger('OCPP');
  private readonly conns = new Map<string, Conn>(); // by identity
  private wss?: WebSocketServer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly moduleRef: ModuleRef,
  ) {}

  /** Called from main.ts with the HTTP server, so chargers share the API's port and TLS. */
  attach(server: Server) {
    this.wss = new WebSocketServer({
      noServer: true,
      handleProtocols: (protocols) => (protocols.has('ocpp1.6') ? 'ocpp1.6' : false),
    });
    server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      const url = req.url ?? '';
      if (!url.startsWith(PATH)) return; // socket.io handles its own path
      this.authenticate(req)
        .then((charger) => {
          if (!charger) {
            socket.write('HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Basic realm="EVShare OCPP"\r\nConnection: close\r\n\r\n');
            socket.destroy();
            return;
          }
          this.wss!.handleUpgrade(req, socket, head, (ws) => this.onConnect(ws, charger.identity, charger.id));
        })
        .catch(() => socket.destroy());
    });
    this.log.log(`OCPP 1.6J ready at ${PATH}<identity>`);
  }

  onModuleDestroy() {
    this.wss?.close();
  }

  private async authenticate(req: IncomingMessage) {
    const identity = decodeURIComponent((req.url ?? '').slice(PATH.length).split(/[/?#]/)[0] ?? '');
    if (!identity) return null;
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Basic ')) return null;
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const sep = decoded.indexOf(':');
    const user = decoded.slice(0, sep);
    const password = decoded.slice(sep + 1);
    if (sep < 0 || user !== identity) return null;
    const charger = await this.prisma.charger.findUnique({ where: { ocppId: identity }, select: { id: true, ocppCredential: { select: { secretHash: true } } } });
    const stored = charger?.ocppCredential?.secretHash;
    if (!charger || !stored) return null;
    const a = Buffer.from(sha256(password), 'hex');
    const b = Buffer.from(stored, 'hex');
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    return { id: charger.id, identity };
  }

  private onConnect(ws: WebSocket, identity: string, chargerId: string) {
    this.conns.get(identity)?.ws.close(1000, 'Replaced by a new connection');
    const conn: Conn = { ws, chargerId, pending: new Map() };
    this.conns.set(identity, conn);
    this.log.log(`Charger ${identity} connected`);
    void this.touch(chargerId);
    ws.on('message', (raw) => void this.onMessage(conn, identity, raw.toString()));
    ws.on('close', () => {
      if (this.conns.get(identity) === conn) this.conns.delete(identity);
      for (const p of conn.pending.values()) p.reject(new Error('Charger disconnected'));
      this.log.log(`Charger ${identity} disconnected`);
    });
    ws.on('error', () => undefined);
  }

  private touch(chargerId: string, data: Record<string, unknown> = {}) {
    return this.prisma.charger.update({ where: { id: chargerId }, data: { ocppLastSeenAt: new Date(), ...data } }).catch(() => undefined);
  }

  private async onMessage(conn: Conn, identity: string, text: string) {
    let msg: unknown[];
    try {
      msg = JSON.parse(text);
      if (!Array.isArray(msg)) throw new Error('not an array');
    } catch {
      return; // not OCPP-J
    }
    const [type, id] = msg as [number, string];
    if (type === 3 || type === 4) {
      const p = conn.pending.get(id);
      if (!p) return;
      clearTimeout(p.timer);
      conn.pending.delete(id);
      if (type === 3) p.resolve((msg[2] ?? {}) as Record<string, unknown>);
      else p.reject(new Error(`${msg[2]}: ${msg[3]}`));
      return;
    }
    if (type !== 2) return;
    const [, , action, payload] = msg as Call;
    try {
      const result = await this.handle(conn.chargerId, identity, action, payload ?? {});
      if (result === null) conn.ws.send(JSON.stringify([4, id, 'NotImplemented', `${action} is not supported`, {}]));
      else conn.ws.send(JSON.stringify([3, id, result]));
    } catch (err) {
      this.log.warn(`${identity} ${action} failed: ${(err as Error).message}`);
      conn.ws.send(JSON.stringify([4, id, 'InternalError', 'Could not process the request', {}]));
    }
  }

  private async handle(chargerId: string, identity: string, action: string, p: Record<string, any>): Promise<Record<string, unknown> | null> {
    const now = new Date().toISOString();
    switch (action) {
      case 'BootNotification':
        await this.touch(chargerId, { ocppVendor: String(p.chargePointVendor ?? '').slice(0, 60) || null, ocppModel: String(p.chargePointModel ?? '').slice(0, 60) || null });
        return { status: 'Accepted', currentTime: now, interval: HEARTBEAT_S };
      case 'Heartbeat':
        await this.touch(chargerId);
        return { currentTime: now };
      case 'StatusNotification':
        // connectorId 0 is the whole charger; keep the status of connector 1 (or the only one).
        if (p.connectorId !== 0) await this.touch(chargerId, { ocppStatus: String(p.status ?? '').slice(0, 30) });
        else await this.touch(chargerId);
        return {};
      case 'Authorize':
        await this.touch(chargerId);
        return { idTagInfo: { status: 'Accepted' } };
      case 'StartTransaction': {
        await this.touch(chargerId);
        const booking = await this.activeBooking(chargerId, String(p.idTag ?? ''));
        const tx = await this.prisma.ocppTransaction.create({
          data: {
            chargerId,
            bookingId: booking?.id ?? null,
            connectorId: Number(p.connectorId) || 1,
            idTag: String(p.idTag ?? '').slice(0, 20),
            meterStartWh: Math.round(Number(p.meterStart) || 0),
            startedAt: p.timestamp ? new Date(p.timestamp) : new Date(),
          },
        });
        return { transactionId: tx.id, idTagInfo: { status: 'Accepted' } };
      }
      case 'MeterValues': {
        await this.touch(chargerId);
        if (p.transactionId === undefined) return {};
        const last = (p.meterValue ?? []).at(-1);
        const { wh, w } = readMeter(last?.sampledValue);
        if (wh !== undefined || w !== undefined) {
          await this.prisma.ocppTransaction.updateMany({
            where: { id: Number(p.transactionId), chargerId },
            data: { ...(wh !== undefined ? { lastMeterWh: wh } : {}), ...(w !== undefined ? { powerW: w } : {}) },
          });
        }
        return {};
      }
      case 'StopTransaction': {
        await this.touch(chargerId);
        const tx = await this.prisma.ocppTransaction.findFirst({ where: { id: Number(p.transactionId), chargerId } });
        if (tx) {
          const meterStopWh = Math.round(Number(p.meterStop) || tx.lastMeterWh || tx.meterStartWh);
          await this.prisma.ocppTransaction.update({
            where: { id: tx.id },
            data: { meterStopWh, stoppedAt: p.timestamp ? new Date(p.timestamp) : new Date(), stopReason: p.reason ? String(p.reason) : null, powerW: 0 },
          });
          if (tx.bookingId) void this.finishBooking(tx.bookingId, (meterStopWh - tx.meterStartWh) / 1000);
        }
        return { idTagInfo: { status: 'Accepted' } };
      }
      case 'DataTransfer':
        return { status: 'UnknownVendorId' };
      case 'DiagnosticsStatusNotification':
      case 'FirmwareStatusNotification':
        await this.touch(chargerId);
        return {};
      default:
        this.log.warn(`${identity} sent unsupported ${action}`);
        return null;
    }
  }

  /** A booking that is running on this charger right now: the driver's booking ref as idTag, or the only one in progress. */
  private async activeBooking(chargerId: string, idTag: string) {
    const live = await this.prisma.booking.findMany({
      where: { chargerId, status: { in: ['CHECKED_IN', 'CHARGING'] } },
      select: { id: true, ref: true },
      orderBy: { start: 'desc' },
    });
    return live.find((b) => b.ref === idTag) ?? (live.length === 1 ? live[0] : null);
  }

  /** The charger stopped (cable out, car full, remote stop): end the booking with the metered kWh. */
  private async finishBooking(bookingId: string, kwh: number) {
    const b = await this.prisma.booking.findUnique({ where: { id: bookingId }, select: { status: true, session: { select: { startedAt: true } } } });
    if (b?.status !== 'CHARGING' || !b.session?.startedAt) return;
    const { SessionsService } = await import('../sessions/sessions.service');
    const sessions = this.moduleRef.get(SessionsService, { strict: false });
    await sessions.end('system', bookingId, { kwh: Math.max(0, Math.round(kwh * 100) / 100) }, 'SYSTEM').catch((e: Error) => this.log.warn(`Auto-end ${bookingId}: ${e.message}`));
  }

  // ---------- Used by sessions ----------

  connected(ocppId: string | null | undefined) {
    return !!ocppId && this.conns.get(ocppId)?.ws.readyState === WebSocket.OPEN;
  }

  private call(ocppId: string, action: string, payload: Record<string, unknown>) {
    const conn = this.conns.get(ocppId);
    if (!conn || conn.ws.readyState !== WebSocket.OPEN) return Promise.reject(new Error('Charger is offline'));
    const id = randomBytes(8).toString('hex');
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(() => {
        conn.pending.delete(id);
        reject(new Error(`${action} timed out`));
      }, CALL_TIMEOUT_MS);
      conn.pending.set(id, { resolve, reject, timer });
      conn.ws.send(JSON.stringify([2, id, action, payload]));
    });
  }

  async remoteStart(ocppId: string, idTag: string) {
    const r = await this.call(ocppId, 'RemoteStartTransaction', { connectorId: 1, idTag: idTag.slice(0, 20) });
    return r.status === 'Accepted';
  }

  async remoteStop(ocppId: string, transactionId: number) {
    const r = await this.call(ocppId, 'RemoteStopTransaction', { transactionId });
    return r.status === 'Accepted';
  }

  /** kWh measured by the charger for a booking so far, if it reported any. */
  async meteredKwh(bookingId: string) {
    const txs = await this.prisma.ocppTransaction.findMany({ where: { bookingId } });
    if (!txs.length) return null;
    const wh = txs.reduce((n, t) => n + Math.max(0, (t.meterStopWh ?? t.lastMeterWh ?? t.meterStartWh) - t.meterStartWh), 0);
    const running = txs.find((t) => !t.stoppedAt) ?? null;
    return { kwh: Math.round(wh / 10) / 100, running };
  }

  // ---------- Host setup ----------

  private wsUrl(identity: string) {
    return `${env().PUBLIC_API_URL.replace(/^http/, 'ws')}${PATH}${identity}`;
  }

  private async own(hostId: string, chargerId: string) {
    const c = await this.prisma.charger.findFirst({ where: { id: chargerId, hostId } });
    if (!c) throw new NotFoundException('Charger not found.');
    return c;
  }

  async status(hostId: string, chargerId: string) {
    const c = await this.own(hostId, chargerId);
    if (!c.ocppId) return { enabled: false };
    const active = await this.prisma.ocppTransaction.findFirst({ where: { chargerId, stoppedAt: null }, orderBy: { id: 'desc' } });
    return {
      enabled: true,
      url: this.wsUrl(c.ocppId),
      identity: c.ocppId,
      connected: this.connected(c.ocppId),
      online: isOnline(c.ocppLastSeenAt),
      lastSeenAt: c.ocppLastSeenAt,
      status: c.ocppStatus,
      vendor: c.ocppVendor,
      model: c.ocppModel,
      charging: active
        ? { since: active.startedAt, kwh: Math.round(((active.lastMeterWh ?? active.meterStartWh) - active.meterStartWh) / 10) / 100, powerKw: active.powerW ? Math.round(active.powerW / 100) / 10 : null }
        : null,
    };
  }

  /** Turns the connection on, or issues a new password. The password is shown once. */
  async enable(hostId: string, chargerId: string) {
    const c = await this.own(hostId, chargerId);
    const identity = c.ocppId ?? `EVS${randomBytes(5).toString('hex').toUpperCase()}`;
    const password = randomBytes(15).toString('base64url');
    await this.prisma.$transaction([
      this.prisma.charger.update({ where: { id: chargerId }, data: { ocppId: identity, smartDeviceId: `ocpp:${identity}` } }),
      this.prisma.ocppCredential.upsert({ where: { chargerId }, create: { chargerId, secretHash: sha256(password) }, update: { secretHash: sha256(password) } }),
    ]);
    this.conns.get(identity)?.ws.close(1008, 'Password changed');
    return { url: this.wsUrl(identity), identity, password };
  }

  async disable(hostId: string, chargerId: string) {
    const c = await this.own(hostId, chargerId);
    if (c.ocppId) this.conns.get(c.ocppId)?.ws.close(1000, 'Disconnected by host');
    await this.prisma.$transaction([
      this.prisma.ocppCredential.deleteMany({ where: { chargerId } }),
      this.prisma.charger.update({ where: { id: chargerId }, data: { ocppId: null, smartDeviceId: null, ocppStatus: null, ocppLastSeenAt: null } }),
    ]);
    return { ok: true };
  }
}

@ApiTags('host')
@Controller('host/chargers/:id/ocpp')
@Roles('HOST')
export class OcppController {
  constructor(private readonly ocpp: OcppService) {}

  @Get()
  status(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.ocpp.status(u.id, id);
  }

  @Post()
  @HttpCode(200)
  enable(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.ocpp.enable(u.id, id);
  }

  @Delete()
  @HttpCode(200)
  disable(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.ocpp.disable(u.id, id);
  }
}
