import { Experience } from '@/api/ll';
import { ParkTime, formatTime } from '@/datetime';

import { WatchTarget, inWindow } from './watchlist';

/**
 * The sentence Autopilot uses when a paid Single Lightning Lane is for sale.
 *
 * Autopilot cannot buy one. The words say so, and nothing in this module
 * calls a hold, offer, or checkout.
 */
export const ILL_ALERT = 'Single LL available — buy in the Disney app';

/**
 * Disney World's own site, the same origin the signed-in WDW client already
 * uses. There is no per-attraction purchase page in the data this app loads,
 * so the link opens that home for the guest to buy from.
 */
export const DISNEY_APP_URL = 'https://disneyworld.disney.go.com/';

export interface IllUpdate {
  experienceId: string;
  name: string;
  message: string;
  level: 'info' | 'warn';
  /** Set only when this sighting should alert. Stable until the offer changes. */
  key?: string;
  returnTime?: ParkTime;
  price?: string;
}

/** Dollars from a tipboard price such as "$15" or "$15.00". */
export function priceDollars(displayPrice?: string): number | undefined {
  if (!displayPrice) return undefined;
  const match = displayPrice.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
  if (!match) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

/**
 * What each Single LL watch should say about the tipboard just fetched.
 *
 * `alert` is an offer worth telling the guest about. `quiet` is everything
 * else being watched, so Today still has a line. A window or a max price,
 * when set, gates the alert. Neither one books anything.
 */
export function scanIll(
  experiences: Experience[],
  targets: WatchTarget[]
): { alert: IllUpdate[]; quiet: IllUpdate[] } {
  const byId = new Map(experiences.map(exp => [exp.id, exp]));
  const alert: IllUpdate[] = [];
  const quiet: IllUpdate[] = [];

  for (const target of targets) {
    if (!target.ill) continue;
    const experience = byId.get(target.experienceId);
    const name = experience?.name ?? target.name ?? target.experienceId;
    const id = target.experienceId;
    if (!experience?.individual) {
      quiet.push({
        experienceId: id,
        name,
        message: 'No Single LL for sale',
        level: 'info',
      });
      continue;
    }
    const offer = experience.individual;
    const price = offer.displayPrice;
    const dollars = priceDollars(price);
    const time = offer.nextAvailableTime;
    if (!offer.available) {
      quiet.push({
        experienceId: id,
        name,
        message: price ? `Sold out · ${price}` : 'Sold out',
        level: 'info',
      });
      continue;
    }
    if (
      target.maxPrice !== undefined &&
      (dollars === undefined || dollars > target.maxPrice)
    ) {
      quiet.push({
        experienceId: id,
        name,
        message:
          dollars === undefined
            ? `Price not readable (${price || 'no price'})`
            : `Above max price · ${price}`,
        level: 'info',
      });
      continue;
    }
    const windowSet = !!(target.after || target.before);
    if (windowSet && !time) {
      quiet.push({
        experienceId: id,
        name,
        message: 'Available, no return time yet',
        level: 'info',
      });
      continue;
    }
    if (time && !inWindow(time, target)) {
      quiet.push({
        experienceId: id,
        name,
        message: `Available at ${formatTime(time)}, outside the window`,
        level: 'info',
      });
      continue;
    }
    const extra = [price, time ? formatTime(time) : undefined].filter(
      (part): part is string => !!part
    );
    const priceKey = dollars !== undefined ? dollars.toFixed(2) : (price ?? '');
    alert.push({
      experienceId: id,
      name,
      message: extra.length ? `${ILL_ALERT} · ${extra.join(' · ')}` : ILL_ALERT,
      level: 'info',
      key: `${id}|${time ? String(time) : ''}|${priceKey}`,
      ...(time ? { returnTime: time } : {}),
      ...(price ? { price } : {}),
    });
  }

  return { alert, quiet };
}
