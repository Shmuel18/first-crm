import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SECRET = 'a'.repeat(64);
const envMock = vi.hoisted(() => ({ PBX_WEBHOOK_SECRET: undefined as string | undefined }));

vi.mock('@/lib/env', () => ({ env: envMock }));
vi.mock('@/features/pbx/services/pbx-events.service', () => ({ recordPbxEvent: vi.fn() }));
vi.mock('@/features/pbx/services/pbx-calls.service', () => ({ applyPbxCallEvent: vi.fn() }));
vi.mock('@/features/pbx/services/pbx-followup.service', () => ({ followUpEndedCall: vi.fn() }));

import { applyPbxCallEvent } from '@/features/pbx/services/pbx-calls.service';
import { recordPbxEvent } from '@/features/pbx/services/pbx-events.service';

import { GET, POST } from './route';

const BASE = 'https://crm.kaufman-finance.com/api/webhooks/pbx';

beforeEach(() => {
  envMock.PBX_WEBHOOK_SECRET = SECRET;
  vi.mocked(recordPbxEvent).mockResolvedValue(true);
});
afterEach(() => vi.clearAllMocks());

describe('/api/webhooks/pbx', () => {
  it('refuses everything while the secret is not configured', async () => {
    envMock.PBX_WEBHOOK_SECRET = undefined;
    const res = await GET(new Request(`${BASE}?token=${SECRET}`));
    expect(res.status).toBe(503);
    expect(recordPbxEvent).not.toHaveBeenCalled();
  });

  it('rejects a missing or wrong token without storing', async () => {
    expect((await GET(new Request(BASE))).status).toBe(401);
    expect((await GET(new Request(`${BASE}?token=${'b'.repeat(64)}`))).status).toBe(401);
    expect(recordPbxEvent).not.toHaveBeenCalled();
  });

  it('stores a GET call event with its params, minus the token', async () => {
    const res = await GET(new Request(`${BASE}?token=${SECRET}&caller=0501234567&ext=200`));
    expect(res.status).toBe(200);
    expect(recordPbxEvent).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', query: { caller: '0501234567', ext: '200' }, bodyText: null }),
    );
  });

  it('stores a JSON POST body raw and parsed, token via header', async () => {
    const body = JSON.stringify({ caller: '0501234567', status: 'answered' });
    const res = await POST(
      new Request(BASE, {
        method: 'POST',
        headers: { 'x-pbx-token': SECRET, 'content-type': 'application/json' },
        body,
      }),
    );
    expect(res.status).toBe(200);
    expect(recordPbxEvent).toHaveBeenCalledWith(
      expect.objectContaining({ bodyText: body, bodyParsed: { caller: '0501234567', status: 'answered' } }),
    );
  });

  it('merges a call event into its call row, and skips non-call bodies', async () => {
    const post = (body: unknown) =>
      POST(
        new Request(`${BASE}?token=${SECRET}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }),
      );
    await post({ call_id: 'c9', event: 'noanswer', status: 'no_answer', caller: '0501234567' });
    expect(applyPbxCallEvent).toHaveBeenCalledWith(
      expect.objectContaining({ callId: 'c9', ended: true, externalPhone: '0501234567' }),
      expect.any(Date),
    );
    vi.mocked(applyPbxCallEvent).mockClear();
    await post({ hello: 'world' });
    expect(applyPbxCallEvent).not.toHaveBeenCalled();
  });

  it('parses a form-encoded body', async () => {
    await POST(
      new Request(`${BASE}?token=${SECRET}`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'caller=0501234567&duration=42',
      }),
    );
    expect(recordPbxEvent).toHaveBeenCalledWith(
      expect.objectContaining({ bodyParsed: { caller: '0501234567', duration: '42' } }),
    );
  });

  it('returns 500 when the write fails, so a retrying PBX resends', async () => {
    vi.mocked(recordPbxEvent).mockResolvedValue(false);
    expect((await GET(new Request(`${BASE}?token=${SECRET}`))).status).toBe(500);
  });

  it('rejects an oversized body', async () => {
    const res = await POST(
      new Request(`${BASE}?token=${SECRET}`, { method: 'POST', body: 'x'.repeat(70_000) }),
    );
    expect(res.status).toBe(413);
    expect(recordPbxEvent).not.toHaveBeenCalled();
  });
});
