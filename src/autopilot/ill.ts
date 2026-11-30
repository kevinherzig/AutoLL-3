import { Booking, LightningLane, isLLSP } from '@/api/itinerary';
import { Experience } from '@/api/ll';
import { ParkTime, formatTime, parkDate } from '@/datetime';

import { improvementBar, improvementMinutes } from './automodify';
import { WatchTarget, inWindow } from './watchlist';

/**
 * The sentence Autopilot uses when a paid Single Lightning Lane is for sale.
 *
 * Autopilot cannot buy one. The words say so, and nothing in this module
 * calls a hold, offer, or checkout.
 */
export const ILL_ALERT = 'Single LL available — buy in the Disney app';

/** Status mark for a Single LL the party already holds. */
export const BOOKED_ILL = 'Booked · watching for better';

/**
 * The alert when the tipboard has an earlier return than the one held.
 *
 * This sentence is the sighting. Whether a modify is attempted is decided
 * by the caller.
 */
export function betterIllMessage(
  name: string,
  next: ParkTime,
  held: ParkTime
): string {
  return `Better Single LL time for ${name}: ${formatTime(next)} (you have ${formatTime(held)}) — change it in the Disney app`;
}

export interface HeldSingleLL {
  experienceId: string;
  name: string;
  returnTime: ParkTime;
}

/**
 * Single Lightning Lanes already on the itinerary for this park and day.
 *
 * One per attraction: the earliest return, which is the one a better time
 * would replace. Read from plans the app already loaded. No new request.
 */
export function heldSinglePasses(
  plans: Booking[],
  parkId: string,
  date: string
): LightningLane[] {
  const byId = new Map<string, LightningLane>();
  for (const plan of plans) {
    if (!isLLSP(plan) || plan.park.id !== parkId) continue;
    const when = heldReturn(plan);
    if (!when || parkDate(when) !== date) continue;
    const prior = byId.get(plan.facilityId);
    const priorTime = prior ? heldReturn(prior)?.time : undefined;
    if (!prior || (priorTime && +when.time < +priorTime)) {
      byId.set(plan.facilityId, plan);
    }
  }
  return [...byId.values()];
}

export function heldSingleLL(
  plans: Booking[],
  parkId: string,
  date: string
): HeldSingleLL[] {
  return heldSinglePasses(plans, parkId, date).flatMap(plan => {
    const when = heldReturn(plan);
    if (!when) return [];
    return [
      {
        experienceId: plan.facilityId,
        name: plan.name,
        returnTime: when.time,
      },
    ];
  });
}

function heldReturn(
  plan: LightningLane
): { date: string; time: ParkTime } | undefined {
  const start = plan.start;
  if (!start.time) return undefined;
  return { date: start.date, time: start.time };
}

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

function bookedIllUpdate(
  experience: Experience | undefined,
  target: WatchTarget,
  booking: HeldSingleLL,
  name: string
): IllUpdate {
  const id = target.experienceId;
  const time = experience?.individual?.available
    ? experience.individual.nextAvailableTime
    : undefined;
  const base = {
    experienceId: id,
    name,
    message: BOOKED_ILL,
    level: 'info' as const,
  };
  if (!time || !inWindow(time, target)) return base;
  if (improvementMinutes(booking.returnTime, time) < improvementBar(target)) {
    return base;
  }
  return {
    ...base,
    message: betterIllMessage(name, time, booking.returnTime),
    key: `better|${id}|${String(time)}`,
    returnTime: time,
  };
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
  targets: WatchTarget[],
  held: HeldSingleLL[] = []
): { alert: IllUpdate[]; quiet: IllUpdate[] } {
  const byId = new Map(experiences.map(exp => [exp.id, exp]));
  const heldById = new Map(held.map(item => [item.experienceId, item]));
  const alert: IllUpdate[] = [];
  const quiet: IllUpdate[] = [];

  for (const target of targets) {
    if (!target.ill) continue;
    const experience = byId.get(target.experienceId);
    const name = experience?.name ?? target.name ?? target.experienceId;
    const id = target.experienceId;
    const booking = heldById.get(id);
    if (booking) {
      const update = bookedIllUpdate(experience, target, booking, name);
      (update.key ? alert : quiet).push(update);
      continue;
    }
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
