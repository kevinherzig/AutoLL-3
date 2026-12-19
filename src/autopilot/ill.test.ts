import { Experience } from '@/api/ll';
import { ParkTime } from '@/datetime';

import {
  BOOKED_ILL,
  ILL_ALERT,
  betterIllMessage,
  priceDollars,
  scanIll,
} from './ill';
import { WatchTarget, parseWatchList, storedWatchList } from './watchlist';

const ride = '80010114';

function experience(individual?: Experience['individual']): Experience {
  return {
    id: ride,
    name: 'Seven Dwarfs Mine Train',
    type: 'ATTRACTION',
    standby: { available: true },
    ...(individual ? { individual } : {}),
  } as unknown as Experience;
}

function watch(extra: Partial<WatchTarget> = {}): WatchTarget {
  return {
    experienceId: ride,
    name: 'Seven Dwarfs Mine Train',
    ill: true,
    ...extra,
  };
}

describe('priceDollars()', () => {
  it('reads a tipboard price', () => {
    expect(priceDollars('$15')).toBe(15);
    expect(priceDollars('$15.00')).toBe(15);
    expect(priceDollars('USD 1,250.50')).toBe(1250.5);
    expect(priceDollars('free')).toBeUndefined();
  });
});

describe('scanIll()', () => {
  const time = new ParkTime(11, 20);

  it('alerts when a Single LL is for sale, with the price and return time', () => {
    const { alert, quiet } = scanIll(
      [
        experience({
          available: true,
          displayPrice: '$15',
          nextAvailableTime: time,
        }),
      ],
      [watch()]
    );
    expect(quiet).toEqual([]);
    expect(alert).toHaveLength(1);
    expect(alert[0]?.message.startsWith(ILL_ALERT)).toBe(true);
    expect(alert[0]?.message).toContain('$15');
    expect(alert[0]?.returnTime).toEqual(time);
    expect(alert[0]?.key).toBe(`${ride}|11:20:00|15.00`);
  });

  it('stays quiet when the return time is outside the window', () => {
    const { alert, quiet } = scanIll(
      [
        experience({
          available: true,
          displayPrice: '$15',
          nextAvailableTime: time,
        }),
      ],
      [watch({ after: new ParkTime(12) })]
    );
    expect(alert).toEqual([]);
    expect(quiet[0]?.message).toContain('outside the window');
  });

  it('stays quiet when the price is over the max', () => {
    const { alert, quiet } = scanIll(
      [
        experience({
          available: true,
          displayPrice: '$20',
          nextAvailableTime: time,
        }),
      ],
      [watch({ maxPrice: 15 })]
    );
    expect(alert).toEqual([]);
    expect(quiet[0]?.message).toContain('Above max price');
  });

  it('alerts at the max price and when no price cap is set', () => {
    const selling = experience({
      available: true,
      displayPrice: '$15',
      nextAvailableTime: time,
    });
    expect(scanIll([selling], [watch({ maxPrice: 15 })]).alert).toHaveLength(1);
    expect(scanIll([selling], [watch()]).alert).toHaveLength(1);
  });

  it('does not alert a sold-out ride or one that is not selling a Single LL', () => {
    expect(
      scanIll(
        [experience({ available: false, displayPrice: '$15' })],
        [watch()]
      ).alert
    ).toEqual([]);
    expect(scanIll([experience()], [watch()]).quiet[0]?.message).toBe(
      'No Single LL for sale'
    );
  });

  it('ignores targets that are not Single LL watches', () => {
    const { alert, quiet } = scanIll(
      [
        experience({
          available: true,
          displayPrice: '$15',
          nextAvailableTime: time,
        }),
      ],
      [{ experienceId: ride }]
    );
    expect(alert).toEqual([]);
    expect(quiet).toEqual([]);
  });

  it('alerts when a held Single LL has a return at least 10 minutes earlier', () => {
    const held = new ParkTime(14);
    const next = new ParkTime(13, 20);
    const { alert, quiet } = scanIll(
      [
        experience({
          available: true,
          displayPrice: '$15',
          nextAvailableTime: next,
        }),
      ],
      [watch()],
      [
        {
          experienceId: ride,
          name: 'Seven Dwarfs Mine Train',
          returnTime: held,
        },
      ]
    );
    expect(quiet).toEqual([]);
    expect(alert[0]?.message).toBe(
      betterIllMessage('Seven Dwarfs Mine Train', next, held)
    );
    expect(alert[0]?.key).toBe(`better|${ride}|13:20:00`);
    expect(alert[0]?.message.includes(ILL_ALERT)).toBe(false);
  });

  it('stays quiet when the earlier time is under 10 minutes or outside the window', () => {
    const held = {
      experienceId: ride,
      name: 'Seven Dwarfs Mine Train',
      returnTime: new ParkTime(14),
    };
    const close = experience({
      available: true,
      displayPrice: '$15',
      nextAvailableTime: new ParkTime(13, 52),
    });
    expect(scanIll([close], [watch()], [held]).alert).toEqual([]);
    expect(scanIll([close], [watch()], [held]).quiet[0]?.message).toBe(
      BOOKED_ILL
    );
    const early = experience({
      available: true,
      displayPrice: '$15',
      nextAvailableTime: new ParkTime(13, 20),
    });
    expect(
      scanIll([early], [watch({ before: new ParkTime(13) })], [held]).alert
    ).toEqual([]);
    const clearsFifteen = experience({
      available: true,
      displayPrice: '$15',
      nextAvailableTime: new ParkTime(13, 40),
    });
    expect(
      scanIll([clearsFifteen], [watch({ minImprovementMinutes: 15 })], [held])
        .alert
    ).toHaveLength(1);
  });

  it('changes the dedup key when the return time changes', () => {
    const first = scanIll(
      [
        experience({
          available: true,
          displayPrice: '$15',
          nextAvailableTime: time,
        }),
      ],
      [watch()]
    ).alert[0]?.key;
    const later = scanIll(
      [
        experience({
          available: true,
          displayPrice: '$15',
          nextAvailableTime: new ParkTime(12),
        }),
      ],
      [watch()]
    ).alert[0]?.key;
    expect(first).not.toBe(later);
  });
});

describe('a saved Single LL watch', () => {
  it('round-trips the flag, the price cap, and the window', () => {
    const loaded = parseWatchList(
      storedWatchList([
        {
          experienceId: ride,
          ill: true,
          maxPrice: 12,
          after: new ParkTime(10),
        },
      ])
    );
    expect(loaded[0]).toMatchObject({
      ill: true,
      maxPrice: 12,
    });
    expect(loaded[0]?.after).toEqual(new ParkTime(10));
  });
});
