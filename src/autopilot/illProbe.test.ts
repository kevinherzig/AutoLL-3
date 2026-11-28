import { mk, wdw } from '@/__fixtures__/resort';
import { authStore } from '@/api/auth';
import { LightningLane } from '@/api/itinerary';
import { MOD_OFFER_PATH } from '@/api/ll';
import { LLClientWDW } from '@/api/ll/wdw';
import { ParkTime } from '@/datetime';
import { RateLimit } from '@/ratelimit';

import {
  modifyOfferRequest,
  probeBlocked,
  probeSecrets,
  redactProbe,
  redactRaw,
  runIllProbe,
} from './illProbe';
import { refusalCount, resetPushback } from './pushback';

jest.mock('@/api/sensor-data', () => ({
  getSensorData: () => 'sensor-secret',
  resetSensorData: jest.fn(),
}));

const booking = {
  type: 'LL',
  subtype: 'SP',
  id: 'ent-real',
  facilityId: '16767284',
  name: 'Seven Dwarfs Mine Train',
  park: mk,
  land: wdw.experience('16767284').land,
  experience: wdw.experience('16767284'),
  start: { date: '2026-09-08', time: new ParkTime(16) },
  cancellable: false,
  modifiable: true,
  guests: [
    { id: 'guest-real-id', name: 'Mickey', entitlementId: 'ent-real-id' },
  ],
} as LightningLane;

beforeEach(() => {
  localStorage.clear();
  resetPushback();
});

describe('modifyOfferRequest()', () => {
  it('matches a Multi Pass modify body, using the Single LL time', () => {
    const { body, targetedTimeSource } = modifyOfferRequest(
      booking,
      new ParkTime(13, 20)
    );
    expect(targetedTimeSource).toBe('individual.nextAvailableTime');
    expect(body).toEqual({
      date: '2026-09-08',
      parkId: mk.id,
      guestIds: ['guest-real-id'],
      targetedTime: '13:20:00',
      ignoredBookedExperienceIds: null,
      experienceId: '16767284',
      originalExperienceId: '16767284',
      originalEntitlementIds: ['ent-real-id'],
    });
    expect(body).not.toHaveProperty('offerType');
  });

  it('uses 08:00:00 when the tipboard has no next time', () => {
    const { body, targetedTimeSource } = modifyOfferRequest(booking);
    expect(targetedTimeSource).toBe('fallback-08:00');
    expect(body.targetedTime).toBe('08:00:00');
  });
});

describe('redaction', () => {
  it('replaces guest and entitlement ids and keeps every other field', () => {
    const secrets = probeSecrets(booking, ['sensor-secret']);
    const shown = redactProbe(
      {
        guestIds: ['guest-real-id'],
        originalEntitlementIds: ['ent-real-id'],
        offerType: 'WHATEVER',
        price: 0,
      },
      secrets
    );
    expect(shown).toEqual({
      guestIds: ['guest-1'],
      originalEntitlementIds: ['entitlement-1'],
      offerType: 'WHATEVER',
      price: 0,
    });
    const raw = redactRaw(
      '{"guestId":"guest-real-id","offerType":"STANDARD","note":"kept"}',
      secrets
    );
    expect(raw).not.toContain('guest-real-id');
    expect(raw).toContain('STANDARD');
    expect(raw).toContain('kept');
  });
});

describe('runIllProbe()', () => {
  it('does not send during the 30s gap or after a refusal', async () => {
    const send = jest.fn();
    const first = await runIllProbe({
      booking,
      send: async () => ({ status: 200, headers: {}, body: '{}' }),
      now: 1_000,
    });
    expect(first.record?.status).toBe(200);
    const blocked = await runIllProbe({
      booking,
      send,
      now: 1_000 + 10_000,
    });
    expect(blocked.blocked).toMatch(/Wait/);
    expect(send).not.toHaveBeenCalled();
    expect(probeBlocked(5_000, 0, { kind: 'refused', at: 4_000 })).toMatch(
      /refused/
    );
  });

  it('stores a redacted copy and notes a 403 without booking', async () => {
    const send = jest.fn(async () => ({
      status: 403,
      headers: {},
      body: '{"guestId":"guest-real-id","reason":"no"}',
    }));
    const { record } = await runIllProbe({ booking, send, now: 100_000 });
    expect(record?.body).not.toContain('guest-real-id');
    expect(record?.body).toContain('no');
    expect(record?.request).not.toEqual(
      expect.objectContaining({ guestIds: ['guest-real-id'] })
    );
    expect(refusalCount()).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('LLClientWDW.probeChangeOffer()', () => {
  it('posts only the modify-offer path', async () => {
    jest.spyOn(authStore, 'getData').mockReturnValue({
      swid: 'swid-real',
      accessToken: 'token-real',
    });
    const enforce = jest.spyOn(RateLimit.prototype, 'enforce');
    const fetchMock = jest.fn(async () => ({
      status: 200,
      headers: {
        get: (name: string) =>
          name.toLowerCase() === 'content-type' ? 'application/json' : null,
      },
      text: async () => '{"offerType":"FLEX","untouched":true}',
    }));
    const prior = global.fetch;
    global.fetch = fetchMock as typeof fetch;
    try {
      const client = new LLClientWDW(wdw);
      const result = await client.probeChangeOffer({
        guestIds: ['guest-real-id'],
      });
      expect(result.status).toBe(200);
      expect(result.body).toContain('untouched');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const url = String(fetchMock.mock.calls[0]?.[0]);
      expect(url).toContain(MOD_OFFER_PATH);
      expect(url).not.toContain('entitlements/book');
      expect(url).not.toContain('cancel');
      const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
      expect(init.method).toBe('POST');
      expect(init.redirect).toBe('manual');
      expect(String(init.body)).toContain('guest-real-id');
      expect(enforce).toHaveBeenCalled();
    } finally {
      global.fetch = prior;
      enforce.mockRestore();
    }
  });
});
