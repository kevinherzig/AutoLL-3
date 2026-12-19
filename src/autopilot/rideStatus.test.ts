import { LLMP } from '@/api/itinerary';
import { DateTime, ParkTime } from '@/datetime';
import { TODAY } from '@/testing';

import { messageForLog, rideRows, statusListOrder } from './rideStatus';
import { WatchTarget } from './watchlist';

const at = (h: number, m = 0) => new ParkTime(h, m);

function target(
  experienceId: string,
  name: string,
  extra: Partial<WatchTarget> = {}
): WatchTarget {
  return { experienceId, name, ...extra };
}

function held(id: string, start: ParkTime, end: ParkTime): LLMP {
  return {
    type: 'LL',
    subtype: 'MP',
    facilityId: id,
    start: new DateTime(TODAY, start),
    end: new DateTime(TODAY, end),
  } as LLMP;
}

describe('rideRows()', () => {
  const targets = [
    target('a', 'Space Mountain', { rank: 1 }),
    target('b', 'Haunted Mansion', { rank: 2, paused: true }),
    target('c', "Peter Pan's Flight", { rank: 3 }),
  ];

  it('keeps the given order and says which rides have not been checked', () => {
    const rows = rideRows({
      targets,
      checks: {
        a: {
          experienceId: 'a',
          name: 'Space Mountain',
          at: at(13, 4),
          message: 'No availability',
          level: 'info',
          checks: 3,
        },
      },
    });
    expect(rows.map(row => row.name)).toEqual([
      'Space Mountain',
      'Haunted Mansion',
      "Peter Pan's Flight",
    ]);
    expect(rows[0]).toMatchObject({
      message: 'No availability',
      checks: 3,
    });
    expect(rows[1]?.message).toBe('Waiting for first check');
    expect(rows[1]?.paused).toBe(true);
    expect(rows[2]?.message).toBe('Waiting for first check');
  });

  it('uses a recorded check ahead of an older log row for the same ride', () => {
    const rows = rideRows({
      targets: [target('a', 'Space Mountain')],
      checks: {
        a: {
          experienceId: 'a',
          name: 'Space Mountain',
          at: at(13, 4),
          message: 'Skipped: later or not enough earlier than current',
          level: 'info',
          checks: 2,
        },
      },
      bookingLog: [
        {
          name: 'Space Mountain',
          at: at(9, 47),
          status: 'booked',
          returnTime: at(11, 5),
        },
      ],
    });
    expect(rows[0]?.message).toMatch(/not enough earlier than current/);
    expect(rows[0]?.at).toEqual(at(13, 4));
  });

  it('falls back to the log and the last skip when nothing was recorded', () => {
    const rows = rideRows({
      targets: [target('a', 'Big Thunder'), target('b', 'Tower of Terror')],
      bookingLog: [
        {
          name: 'Big Thunder',
          at: at(9, 47),
          status: 'booked',
          returnTime: at(11, 5),
        },
      ],
      lastSkip: {
        name: 'Tower of Terror',
        reason: 'offer-outside-window',
        at: at(11, 43),
      },
    });
    expect(rows[0]?.message).toBe('Booked for 11:05 AM');
    expect(rows[1]?.message).toBe(
      'Skipped: the offered time was outside the window'
    );
  });

  it('shows the return window plans currently hold', () => {
    const rows = rideRows({
      targets: [target('hm', 'Haunted Mansion')],
      held: [held('hm', at(14), at(15))],
    });
    expect(rows[0]?.held).toEqual({ start: at(14), end: at(15) });
    expect(rows[0]?.message).toBe('Waiting for first check');
  });
});

describe('statusListOrder()', () => {
  it('lifts Single LL watches without reordering either group', () => {
    const ordered = statusListOrder([
      target('space', 'Space Mountain', { rank: 1, autoBook: true }),
      target('late', 'Seven Dwarfs Mine Train', { rank: 9, ill: true }),
      target('haunt', 'Haunted Mansion', { rank: 2, autoModify: true }),
      target('tron', 'TRON', { rank: 3, ill: true }),
      target('unranked', 'Jungle Cruise', { autoBook: true }),
    ]);
    expect(ordered.map(item => item.experienceId)).toEqual([
      'late',
      'tron',
      'space',
      'haunt',
      'unranked',
    ]);
  });
});

describe('messageForLog()', () => {
  it('names a failure without repeating the attraction', () => {
    expect(
      messageForLog({
        name: 'Space Mountain',
        at: at(10),
        status: 'failed',
        detail: 'Network request failed (403 offer)',
      }).message
    ).toBe('Failed: Network request failed (403 offer)');
  });
});
