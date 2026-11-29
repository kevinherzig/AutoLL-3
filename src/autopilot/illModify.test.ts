import { mk, wdw } from '@/__fixtures__/resort';
import { RequestError } from '@/api/client';
import { LightningLane } from '@/api/itinerary';
import { DateTime, ParkTime } from '@/datetime';

import {
  SINGLE_PASS_MODIFY_GAP_MS,
  attemptSinglePassModify,
  betterSinglePassAlert,
  singlePassModifyDue,
  singlePassModifyLogDetail,
} from './illModify';

const ride = '80010114';
const held = new ParkTime(16);
const next = new ParkTime(11);

function booking(): LightningLane {
  return {
    type: 'LL',
    subtype: 'SP',
    id: 'sp-1',
    facilityId: ride,
    name: 'Space Mountain',
    park: mk,
    experience: wdw.experience(ride),
    land: wdw.experience(ride).land,
    start: new DateTime(DateTime.now().date, held),
    end: new DateTime(DateTime.now().date, new ParkTime(17)),
    modifiable: false,
    guests: [{ id: 'g1', name: 'A', entitlementId: 'ent-sp' }],
  } as LightningLane;
}

const target = { experienceId: ride, ill: true };

describe('attemptSinglePassModify()', () => {
  it('sends the Multi Pass modify offer with the booking entitlements', async () => {
    const offer = jest.fn(async () => ({
      id: 'offer-1',
      offerSetId: 'set-1',
      start: new DateTime(DateTime.now().date, next),
      end: new DateTime(DateTime.now().date, new ParkTime(12)),
      experience: wdw.experience(ride),
      guests: { eligible: [], ineligible: [] },
      itinerary: [],
      booking,
    }));
    const book = jest.fn(async () => ({
      start: new DateTime(DateTime.now().date, next),
    }));
    const result = await attemptSinglePassModify({
      target,
      experience: wdw.experience(ride),
      booking: booking(),
      held,
      candidate: next,
      offer: offer as never,
      book: book as never,
    });
    expect(result.status).toBe('modified');
    expect(offer).toHaveBeenCalledWith(
      expect.anything(),
      [expect.objectContaining({ id: 'g1', entitlementId: 'ent-sp' })],
      expect.objectContaining({
        targetTime: next,
        booking: expect.objectContaining({
          guests: [expect.objectContaining({ entitlementId: 'ent-sp' })],
        }),
      })
    );
    expect(book).toHaveBeenCalledTimes(1);
  });

  it('records a 410 body and does not book', async () => {
    const offer = jest.fn(async () => {
      throw new RequestError(
        { ok: false, status: 410, data: { message: 'not modifiable' } },
        'Request failed',
        '/mod'
      );
    });
    const book = jest.fn();
    const result = await attemptSinglePassModify({
      target,
      experience: wdw.experience(ride),
      booking: booking(),
      held,
      candidate: next,
      offer: offer as never,
      book: book as never,
    });
    expect(result.status).toBe('failed');
    expect(result.httpStatus).toBe(410);
    expect(result.body).toContain('not modifiable');
    expect(singlePassModifyLogDetail(result)).toBe(
      '410 {"message":"not modifiable"}'
    );
    expect(book).not.toHaveBeenCalled();
  });

  it('does not send again inside the gap', () => {
    const now = 1_000_000;
    expect(singlePassModifyDue(now, now + 60_000)).toBe(false);
    expect(singlePassModifyDue(now, now + SINGLE_PASS_MODIFY_GAP_MS)).toBe(
      true
    );
  });

  it('names the ride and both times', () => {
    expect(betterSinglePassAlert('Space Mountain', held, next)).toEqual({
      title: 'Better Single Pass: Space Mountain',
      body: '4:00 PM now, 11:00 AM available',
    });
  });
});
