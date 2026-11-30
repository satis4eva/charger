// End-to-end check of the OCPP 1.6J server: a simulated charger connects, boots, charges and stops.
// Run against a running API: API_URL=http://localhost:4000 node test/ocpp-e2e.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { WebSocket } = require('ws');
const API = process.env.API_URL ?? 'http://localhost:4000';

async function json(method, path, body, token) {
  const res = await fetch(`${API}/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(`${API}/health`)).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 1000));
}

const email = `ocpp-${Date.now()}@example.com`;
const { accessToken } = await json('POST', '/auth/register', { email, password: 'test-password-1', firstName: 'Ocpp', lastName: 'Test', asHost: true });
const charger = await json(
  'POST',
  '/host/chargers',
  { title: 'OCPP test charger', addressLine1: '10 Downing Street', town: 'London', postcode: 'SW1A 2AA', connector: 'TYPE2_TETHERED', powerKw: 7, hasPermission: true },
  accessToken,
);
const creds = await json('POST', `/host/chargers/${charger.id}/ocpp`, undefined, accessToken);
assert.match(creds.url, /\/ocpp\/EVS[0-9A-F]{10}$/);
console.log('credentials issued for', creds.identity);

const wsUrl = creds.url.replace(/^wss?:\/\/[^/]+/, API.replace(/^http/, 'ws'));

// Wrong password is refused
await new Promise((resolve) => {
  const bad = new WebSocket(wsUrl, 'ocpp1.6', { headers: { Authorization: `Basic ${Buffer.from(`${creds.identity}:wrong`).toString('base64')}` } });
  bad.on('unexpected-response', (_req, res) => {
    assert.equal(res.statusCode, 401);
    resolve();
  });
  bad.on('open', () => assert.fail('wrong password was accepted'));
  bad.on('error', () => resolve());
});
console.log('wrong password refused');

const ws = new WebSocket(wsUrl, 'ocpp1.6', { headers: { Authorization: `Basic ${Buffer.from(`${creds.identity}:${creds.password}`).toString('base64')}` } });
await new Promise((resolve, reject) => {
  ws.on('open', resolve);
  ws.on('error', reject);
});
assert.equal(ws.protocol, 'ocpp1.6');

const pending = new Map();
let n = 0;
ws.on('message', (raw) => {
  const msg = JSON.parse(raw.toString());
  if (msg[0] === 3 || msg[0] === 4) pending.get(msg[1])?.(msg);
});
const call = (action, payload) =>
  new Promise((resolve) => {
    const id = String(++n);
    pending.set(id, resolve);
    ws.send(JSON.stringify([2, id, action, payload]));
  });

const boot = await call('BootNotification', { chargePointVendor: 'TestVendor', chargePointModel: 'Sim-1' });
assert.equal(boot[2].status, 'Accepted');
assert.equal((await call('Heartbeat', {}))[0], 3);
assert.equal((await call('StatusNotification', { connectorId: 1, errorCode: 'NoError', status: 'Preparing' }))[0], 3);
const start = await call('StartTransaction', { connectorId: 1, idTag: 'HOST', meterStart: 1000, timestamp: new Date().toISOString() });
const txId = start[2].transactionId;
assert.equal(typeof txId, 'number');
assert.equal(start[2].idTagInfo.status, 'Accepted');
await call('MeterValues', {
  connectorId: 1,
  transactionId: txId,
  meterValue: [{ timestamp: new Date().toISOString(), sampledValue: [{ value: '3.5', measurand: 'Energy.Active.Import.Register', unit: 'kWh' }, { value: '7000', measurand: 'Power.Active.Import', unit: 'W' }] }],
});

const live = await json('GET', `/host/chargers/${charger.id}/ocpp`, undefined, accessToken);
assert.equal(live.connected, true);
assert.equal(live.vendor, 'TestVendor');
assert.equal(live.charging.kwh, 2.5);
assert.equal(live.charging.powerKw, 7);
console.log('live status:', JSON.stringify(live.charging));

const stop = await call('StopTransaction', { transactionId: txId, meterStop: 9000, timestamp: new Date().toISOString(), reason: 'EVDisconnected' });
assert.equal(stop[2].idTagInfo.status, 'Accepted');
const unknown = await call('ReserveNow', {});
assert.equal(unknown[0], 4);

const after = await json('GET', `/host/chargers/${charger.id}/ocpp`, undefined, accessToken);
assert.equal(after.charging, null);
ws.close();
console.log('OCPP e2e passed');
process.exit(0);
