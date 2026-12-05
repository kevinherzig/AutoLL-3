import { Experience, FlexExperience, HourlyTimes, Offer } from '@/api/ll';
import { ParkTime, formatTime } from '@/datetime';
import kvdb from '@/kvdb';
import { storageKey } from '@/storageNamespace';
import type { StorageKey } from '@/storageNamespace';

export const WATCHLIST_KEY = storageKey('autopilot.watchlist');

/**
 * Where a build keeps its watch list.
 *
 * Parameterised because more than one bookmarklet runs on Disney's origin and
 * they therefore share one `localStorage`. NextLL sets a single target for a
 * single goal; without its own key it would silently overwrite the list
 * Autopilot had been carrying all day.
 */
export type WatchListKey = StorageKey;

export interface WatchTarget {
  experienceId: string;
  /** Human-readable fallback when Disney does not list this ID today. */
  name?: string;
  /**
   * Smallest gain, in minutes, worth moving this reservation for.
   *
   * Absent means the engine's own default (30), which exists to stop an
   * unattended Autopilot churning a reservation for a few minutes at a time.
   * A search the user started by naming a time is the opposite case -- they
   * are standing there asking for that slot -- so it supplies a low value and
   * the bounds do the work of deciding what is acceptable.
   *
   * Only ever set by a foreground search. An Autopilot watch-list target
   * leaves it undefined and behaves exactly as before.
   */
  minImprovementMinutes?: number;
  /** A plan belongs to one park and one park day; absent means legacy/global. */
  parkId?: string;
  date?: string;
  /** User preference within this day plan. Lower ranks are tried first. */
  rank?: number;
  /** Book this easy early attraction first to unlock the day's Tier 1 strategy. */
  passkey?: boolean;
  /** Earliest acceptable return time, inclusive. */
  after?: ParkTime;
  /** Latest acceptable return time, inclusive. */
  before?: ParkTime;
  /**
   * Book this automatically when it appears within the window.
   *
   * Opt-in per attraction, and off by default: alerting is cheap to get wrong
   * while booking is not, so the two are deliberately separate decisions.
   */
  autoBook?: boolean;
  /**
   * Move an existing reservation for this attraction to a better time.
   *
   * Separate from `autoBook` on purpose. Booking risks spending an
   * entitlement you did not have; modifying puts one you already hold through
   * a round trip, and a bad modify can leave the day worse than before. Some
   * people will want one and not the other.
   */
  autoModify?: boolean;
  /**
   * Book any available time first, then move it toward the window.
   *
   * Wait Magic's "start wide, then narrow in": a wide search finds
   * availability far more often than a narrow one, and holding *something*
   * beats holding nothing while waiting for the perfect time. With nothing
   * held, this books whatever is offered regardless of the window; once
   * something is held, the window becomes the goal the modify step works
   * toward. Implies both booking and moving.
   */
  bookThenMove?: boolean;
  /**
   * Keep watching and alerting, but take no action.
   *
   * For controlling order by hand: pause the lesser attractions so a
   * higher-priority one gets booked first, then resume them. A paused
   * attraction also stops causing a Tier 1 hold for others, since pausing it
   * is a statement that it should not be booked right now.
   */
  paused?: boolean;
  /**
   * When the party is full, give up its worst-ranked reservation for this one.
   *
   * Wait Magic's "Attraction Swap", and the safe form of its "don't be afraid
   * to cancel" advice: the swap is a single atomic request on Disney's side,
   * so the old reservation is released only if the new one is secured. Applies
   * only when all slots are held -- with one free, a plain booking keeps both.
   * Implies booking when a slot is free.
   */
  autoSwap?: boolean;
  /**
   * Watch this attraction's paid Single Lightning Lane and alert when one is
   * for sale. Never books, holds, or checks out. A return-time window, when
   * set, gates that alert.
   */
  ill?: boolean;
  /** Alert only when the posted price is at or under this many dollars. */
  maxPrice?: number;
}

export interface WatchHit {
  target: WatchTarget;
  experience: FlexExperience;
  returnTime: ParkTime;
  /**
   * Whether `returnTime` falls inside the target's window.
   *
   * Carried rather than filtered on, so the window can govern *acting* while
   * alerts stay wide. A window that also silenced alerts would hide the one
   * thing worth knowing -- that the ride came back at all -- and leave the
   * user staring at a screen that says nothing happened.
   */
  inWindow: boolean;
}

/** Whether a target has any automatic action armed. */
export function targetActs(
  target: Pick<
    WatchTarget,
    'autoBook' | 'autoModify' | 'bookThenMove' | 'autoSwap'
  >
): boolean {
  return !!(
    target.autoBook ||
    target.autoModify ||
    target.bookThenMove ||
    target.autoSwap
  );
}

/** Whether a target belongs to the park/date currently being operated. */
export function targetApplies(
  target: WatchTarget,
  parkId: string,
  date: string
): boolean {
  return (
    (!target.parkId || target.parkId === parkId) &&
    (!target.date || target.date === date)
  );
}

/**
 * An experience with a Lightning Lane actually on offer.
 *
 * `FlexExperience` only makes `flex` required -- `nextAvailableTime` stays
 * optional within it -- so it is not enough to guarantee a return time. This
 * narrows both, which is the invariant a `WatchHit` depends on.
 */
type FlexOffer = FlexExperience & {
  flex: FlexExperience['flex'] & { nextAvailableTime: ParkTime };
};

function hasFlexOffer(exp: Experience): exp is FlexOffer {
  return !!exp.flex?.available && !!exp.flex.nextAvailableTime;
}

/**
 * Whether a return time falls inside a target's window.
 *
 * Comparison goes through `ParkTime.valueOf()`, which measures from a 4am day
 * start, so a window ending after midnight still orders correctly.
 */
export function inWindow(returnTime: ParkTime, target: WatchTarget): boolean {
  if (target.after && +returnTime < +target.after) return false;
  if (target.before && +returnTime > +target.before) return false;
  return true;
}

/**
 * Earliest return that sits inside the window.
 *
 * The tipboard and a generated offer name one time, usually the earliest of
 * the day. A 2:00 PM slot does not mean 4:30–5:30 is empty, so every returned
 * slot is scanned and the earliest one inside the window is the one to book.
 */
export function earliestInWindow(
  times: readonly ParkTime[],
  target: WatchTarget
): ParkTime | undefined {
  let best: ParkTime | undefined;
  for (const time of times) {
    if (!inWindow(time, target)) continue;
    if (best === undefined || +time < +best) best = time;
  }
  return best;
}

/**
 * What to ask Disney for when the tipboard's earliest time misses the window.
 *
 * An advertised time before the window can still hide later slots inside it,
 * so the request names the window's start. An advertised time already past
 * the window cannot: the tipboard's time is the earliest, and nothing earlier
 * than it exists. A time already inside is asked for as itself.
 */
export function windowAskTime(
  target: WatchTarget,
  advertised: ParkTime
): ParkTime | undefined {
  if (inWindow(advertised, target)) return advertised;
  if (
    target.after &&
    +advertised < +target.after &&
    (!target.before || +target.after <= +target.before)
  ) {
    return target.after;
  }
  return undefined;
}

/** Status line for a return that is inside the window, not the earlier miss. */
export function windowStatus(time: ParkTime): string {
  return `Return time ${formatTime(time)}`;
}

/**
 * Move an offer that landed outside the window onto the earliest slot inside.
 *
 * Generating an offer asks for one time and Disney answers with one offer,
 * often the earliest of the day even when a later hour was named. The times
 * list is what actually enumerates the slots. Undefined when none of them
 * sit inside the window, in which case the offer must not be booked.
 */
export async function shiftOfferIntoWindow<B extends Offer['booking']>(
  offer: Offer<B>,
  target: WatchTarget,
  listTimes: (offer: Offer<B>) => Promise<HourlyTimes>,
  changeTime: (offer: Offer<B>, time: ParkTime) => Promise<Offer<B>>
): Promise<Offer<B> | undefined> {
  if (inWindow(offer.start.time, target)) return offer;
  const pick = earliestInWindow((await listTimes(offer)).flat(), target);
  if (!pick) return undefined;
  if (+pick === +offer.start.time) return offer;
  return changeTime(offer, pick);
}

/**
 * Watched experiences that are bookable right now.
 *
 * Every available match is returned, each flagged with whether its return time
 * falls inside the target's window; the caller decides what the window gates.
 * Pure: takes the experience list the poller just fetched and returns matches,
 * so the interesting logic is testable without a clock, a network, or React.
 */
export function matchWatchList(
  experiences: Experience[],
  targets: WatchTarget[]
): WatchHit[] {
  if (targets.length === 0) return [];
  const byId = new Map(targets.map(t => [t.experienceId, t]));
  const hits: WatchHit[] = [];
  for (const experience of experiences) {
    const target = byId.get(experience.id);
    if (!target) continue;
    // `experienced` means the party has already used this attraction or hit
    // its limit, so an offer here is not actually bookable.
    if (experience.experienced) continue;
    if (!hasFlexOffer(experience)) continue;
    const returnTime = experience.flex.nextAvailableTime;
    hits.push({
      target,
      experience,
      returnTime,
      inWindow: inWindow(returnTime, target),
    });
  }
  return hits;
}

/**
 * Pick which hits are newly worth alerting on.
 *
 * Alerts are edge-triggered, keyed on experience id: in burst mode the poller
 * ticks about once a second, so alerting on every matching tick would fire
 * sixty notifications a minute for one available ride. An experience alerts
 * when it starts matching, stays quiet while it keeps matching, and becomes
 * eligible again only after it stops matching (sold out, moved outside the
 * window, or got booked).
 *
 * Returns the next "already alerted" set alongside the hits to fire, so the
 * caller holds the state and this stays a pure function.
 */
export function selectNewAlerts(
  hits: WatchHit[],
  alreadyAlerted: ReadonlySet<string>
): { toAlert: WatchHit[]; alerted: Set<string> } {
  const alerted = new Set(hits.map(h => h.experience.id));
  const toAlert = hits.filter(h => !alreadyAlerted.has(h.experience.id));
  return { toAlert, alerted };
}

interface StoredTarget {
  experienceId: string;
  name?: string;
  parkId?: string;
  date?: string;
  rank?: number;
  passkey?: boolean;
  after?: string;
  before?: string;
  minImprovementMinutes?: number;
  /**
   * Persisted so a party set up once keeps working all day. Safe because the
   * autopilot on/off state is deliberately *not* persisted -- nothing can book
   * until the user turns it on again, in person, after a reload.
   */
  autoBook?: boolean;
  autoModify?: boolean;
  bookThenMove?: boolean;
  paused?: boolean;
  autoSwap?: boolean;
  ill?: boolean;
  maxPrice?: number;
}

/** `ParkTime.from` throws on garbage; treat an unparseable bound as absent. */
export function parseBound(value?: string): ParkTime | undefined {
  if (!value) return undefined;
  try {
    return ParkTime.from(value);
  } catch {
    return undefined;
  }
}

/**
 * Load the saved watch list.
 *
 * Stored as plain strings because `ParkTime` serializes to `"HH:MM:SS"` via
 * `toJSON()` but does not revive itself from JSON.
 *
 * Bounds are parsed independently of the entry: a corrupt `after`/`before`
 * drops just that bound and keeps the target. Dropping the whole target would
 * silently discard a watch the user deliberately set, and a missed alert is
 * harder to notice than an early one.
 */
export function loadWatchList(
  key: WatchListKey = WATCHLIST_KEY
): WatchTarget[] {
  try {
    return parseWatchList(kvdb.get(key));
  } catch {
    return [];
  }
}

/**
 * Facility ids Disney replaced with a new listing of the same place.
 *
 * 412604727 is the entertainment row for Bluey's Wild World. The tipboard
 * offers the attraction as 412862995. A watch saved against the old id would
 * never see that offer.
 */
const REPLACED_EXPERIENCE_IDS: Record<string, string> = {
  '412604727': '412862995',
};

export function canonicalExperienceId(id: string): string {
  return REPLACED_EXPERIENCE_IDS[id] ?? id;
}

/**
 * The targets in whatever was stored, or in a backup being restored: one set of
 * rules for both, so a restored list is one the loader would have accepted.
 *
 * A replaced facility id is rewritten onto the id Disney lists now. If both
 * the old and the new id were saved, the new one is kept.
 */
export function parseWatchList(stored: unknown): WatchTarget[] {
  if (!Array.isArray(stored)) return [];
  const seen = new Set<string>();
  return (stored as StoredTarget[]).flatMap(t => {
    if (typeof t?.experienceId !== 'string') return [];
    const experienceId = canonicalExperienceId(t.experienceId);
    if (seen.has(experienceId)) return [];
    seen.add(experienceId);
    const after = parseBound(t.after);
    const before = parseBound(t.before);
    return [
      {
        experienceId,
        ...(typeof t.name === 'string' ? { name: t.name } : {}),
        ...(typeof t.parkId === 'string' ? { parkId: t.parkId } : {}),
        ...(typeof t.date === 'string' ? { date: t.date } : {}),
        ...(typeof t.rank === 'number' && Number.isFinite(t.rank)
          ? { rank: t.rank }
          : {}),
        ...(typeof t.minImprovementMinutes === 'number' &&
        Number.isFinite(t.minImprovementMinutes)
          ? { minImprovementMinutes: t.minImprovementMinutes }
          : {}),
        ...(t.passkey === true ? { passkey: true } : {}),
        ...(after ? { after } : {}),
        ...(before ? { before } : {}),
        // Only a literal `true` enables booking. Anything else stored here --
        // a truthy string, a number from a hand-edited value -- reads as off,
        // since the failure mode of guessing wrong is an unwanted booking.
        ...(t.autoBook === true ? { autoBook: true } : {}),
        ...(t.autoModify === true ? { autoModify: true } : {}),
        ...(t.bookThenMove === true ? { bookThenMove: true } : {}),
        ...(t.paused === true ? { paused: true } : {}),
        ...(t.autoSwap === true ? { autoSwap: true } : {}),
        ...(t.ill === true ? { ill: true } : {}),
        ...(typeof t.maxPrice === 'number' &&
        Number.isFinite(t.maxPrice) &&
        t.maxPrice >= 0
          ? { maxPrice: t.maxPrice }
          : {}),
      },
    ];
  });
}

export function saveWatchList(
  targets: WatchTarget[],
  key: WatchListKey = WATCHLIST_KEY
): void {
  kvdb.set<StoredTarget[]>(key, storedWatchList(targets));
}

export function storedWatchList(targets: WatchTarget[]): StoredTarget[] {
  return targets.map(t => ({
    experienceId: t.experienceId,
    ...(t.name ? { name: t.name } : {}),
    ...(t.parkId ? { parkId: t.parkId } : {}),
    ...(t.date ? { date: t.date } : {}),
    ...(typeof t.rank === 'number' ? { rank: t.rank } : {}),
    ...(typeof t.minImprovementMinutes === 'number'
      ? { minImprovementMinutes: t.minImprovementMinutes }
      : {}),
    ...(t.passkey ? { passkey: true } : {}),
    ...(t.after ? { after: String(t.after) } : {}),
    ...(t.before ? { before: String(t.before) } : {}),
    ...(t.autoBook ? { autoBook: true } : {}),
    ...(t.autoModify ? { autoModify: true } : {}),
    ...(t.bookThenMove ? { bookThenMove: true } : {}),
    ...(t.paused ? { paused: true } : {}),
    ...(t.autoSwap ? { autoSwap: true } : {}),
    ...(t.ill ? { ill: true } : {}),
    ...(typeof t.maxPrice === 'number' &&
    Number.isFinite(t.maxPrice) &&
    t.maxPrice >= 0
      ? { maxPrice: t.maxPrice }
      : {}),
  }));
}
