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
  const at = (h: number, m = 0, s = 0) => new ParkTime(h, m, s);

  it('matches a Multi Pass modify body, using a future tipboard time', () => {
    const { body, targetedTimeSource } = modifyOfferRequest(booking, {
      now: at(12),
      nextAvailable: at(13, 20),
    });
    expect(targetedTimeSource).toBe('tipboard-next');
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

  it('carries the chosen offerType in the body, and none when unset', () => {
    const individual = modifyOfferRequest(booking, {
      now: at(12),
      offerType: 'INDIVIDUAL',
    });
    expect(individual.targetedTimeSource).toBe('booked-start');
    expect(individual.body.offerType).toBe('INDIVIDUAL');
    const flex = modifyOfferRequest(booking, {
      now: at(12),
      offerType: 'FLEX',
    });
    expect(flex.body.offerType).toBe('FLEX');
  });

  it('skips a past tipboard time and uses the booked start when that is still ahead', () => {
    const { body, targetedTimeSource } = modifyOfferRequest(booking, {
      now: at(15),
      nextAvailable: at(8),
    });
    expect(targetedTimeSource).toBe('booked-start');
    expect(body.targetedTime).toBe('16:00:00');
  });

  it('uses now plus 30 minutes, rounded up, when both times are past', () => {
    const onTheMark = modifyOfferRequest(booking, { now: at(17) });
    expect(onTheMark.targetedTimeSource).toBe('now+30');
    expect(onTheMark.body.targetedTime).toBe('17:30:00');
    const rounded = modifyOfferRequest(booking, { now: at(17, 1) });
    expect(rounded.body.targetedTime).toBe('17:35:00');
    const withSeconds = modifyOfferRequest(booking, { now: at(17, 31, 10) });
    expect(withSeconds.body.targetedTime).toBe('18:05:00');
  });

  it('sends a typed future time and ignores a typed past time', () => {
    const typed = modifyOfferRequest(booking, {
      now: at(15),
      override: at(18, 10),
    });
    expect(typed.targetedTimeSource).toBe('override');
    expect(typed.body.targetedTime).toBe('18:10:00');
    const past = modifyOfferRequest(booking, {
      now: at(15),
      override: at(8),
    });
    expect(past.targetedTimeSource).toBe('booked-start');
    expect(past.body.targetedTime).toBe('16:00:00');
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

  it('sends and records the offerType it was given, and none when unset', async () => {
    const bodies: unknown[] = [];
    const send = jest.fn(async (data: unknown) => {
      bodies.push(data);
      return { status: 200, headers: {}, body: '{}' };
    });
    const withType = await runIllProbe({
      booking,
      send,
      now: 100_000,
      offerType: 'INDIVIDUAL',
    });
    expect(withType.record?.offerType).toBe('INDIVIDUAL');
    expect(bodies[0]).toEqual(
      expect.objectContaining({ offerType: 'INDIVIDUAL' })
    );
    const withoutType = await runIllProbe({
      booking,
      send,
      now: 200_000,
    });
    expect(withoutType.record?.offerType).toBeUndefined();
    expect(bodies[1]).not.toHaveProperty('offerType');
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
    global.fetch = fetchMock as unknown as typeof fetch;
    try {
      const client = new LLClientWDW(wdw);
      const result = await client.probeChangeOffer({
        guestIds: ['guest-real-id'],
      });
      expect(result.status).toBe(200);
      expect(result.body).toContain('untouched');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const call = fetchMock.mock.calls[0] as unknown as [unknown, RequestInit];
      const url = String(call?.[0]);
      expect(url).toContain(MOD_OFFER_PATH);
      expect(url).not.toContain('entitlements/book');
      expect(url).not.toContain('cancel');
      const init = call?.[1];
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
