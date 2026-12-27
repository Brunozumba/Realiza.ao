import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../src/server/app.ts';

const server = createApiApp().listen(0);
let baseUrl = '';

before(async () => {
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test('healthcheck reports service and configured persistence mode', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  const data = await response.json() as { ok: boolean; service: string; database: string };
  assert.equal(response.status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.service, 'realiza.ao');
  assert.ok(['neon', 'memory'].includes(data.database));
});

test('public event catalogue returns server-side records', async () => {
  const response = await fetch(`${baseUrl}/api/events`);
  const data = await response.json() as { events?: Array<{ id: string; tiers: unknown[] }> };
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(data.events));
  assert.ok((data.events?.length || 0) > 0);
  assert.ok(data.events?.every((event) => event.id && Array.isArray(event.tiers)));
});

test('public campaign endpoint returns active campaigns only', async () => {
  const response = await fetch(`${baseUrl}/api/campaigns`);
  const data = await response.json() as { campaigns?: Array<{ active: boolean }> };
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(data.campaigns));
  assert.ok(data.campaigns?.every((campaign) => campaign.active));
});

test('payment initiation fails closed when gateway and sandbox are not configured', async () => {
  const response = await fetch(`${baseUrl}/api/payments/mcx/initiate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ buyerName: 'Teste Utilizador', buyerEmail: 'teste@example.com', phone: '923456789', items: [] }),
  });
  assert.equal(response.status, 503);
});

test('ticket verification requires an authenticated staff session', async () => {
  const response = await fetch(`${baseUrl}/api/tickets/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'RLZ-TEST-12345678' }),
  });
  assert.equal(response.status, 401);
});
