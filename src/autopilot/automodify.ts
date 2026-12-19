import type { RequestControl } from '@/api/client';
import { Booking, LLMP, isLLMP, typelessId } from '@/api/itinerary';
import { Guest, Guests, Offer, OfferError, OfferExperience } from '@/api/ll';
import { ParkTime, formatTime, parkDate } from '@/datetime';

import {
  AutoBookLedger,
  BookLedger,
  ClashCheck,
  actionWasRejected,
  withAttemptDispatch,
} from './autobook';
import { WatchTarget, inWindow } from './watchlist';

/**
 * Smallest gain worth modifying an existing booking for, in minutes.
 *
 * Modifying is not free: it spends requests, and it puts a reservation you
 * already hold through a round trip. Trading a 7:10pm return for a 6:55pm one
 * is not worth that, so small improvements are ignored.
 */
export const MIN_IMPROVEMENT_MINUTES = 10;

/**
 * Highest bar a target may ask for.
 *
 * Separate from the default: a person who types 15, 20, or 30 is asking for
 * that bar, and clamping those down to the default would ignore the field.
 */
export const MAX_IMPROVEMENT_MINUTES = 30;

/**
 * The smallest gain a search the user named a time for will accept.
 *
 * One minute rather than zero: a "move" to the same time is not a move, and
 * spending a modify to achieve nothing is the one outcome worse than not
 * moving. What is *wanted* is decided by the target's bounds, which
 * `inWindow` already enforces in both directions; this only rules out the
 * no-op.
 */
export const MIN_TARGETED_IMPROVEMENT_MINUTES = 1;

/**
 * The bar this move has to clear.
 *
 * A target may ask for a lower bar than the unattended default, because a
 * person standing in front of the screen asking for a particular slot is not
 * the case the default rule was written for. It may ask for a higher bar
 * than the default, up to `MAX_IMPROVEMENT_MINUTES`, and it may not ask for
 * zero or a negative -- clamped here rather than at the storage boundary so
 * that every caller is covered, including a hand-edited watch list.
 */
export function improvementBar(target: {
  minImprovementMinutes?: number;
}): number {
  const asked = target.minImprovementMinutes;
  if (asked === undefined || !Number.isFinite(asked)) {
    return MIN_IMPROVEMENT_MINUTES;
  }
  return Math.min(
    MAX_IMPROVEMENT_MINUTES,
    Math.max(MIN_TARGETED_IMPROVEMENT_MINUTES, asked)
  );
}

export type ModifySkipReason =
  | 'not-enabled'
  | 'no-longer-wanted'
  | 'no-existing-booking'
  | 'not-modifiable'
  | 'not-an-improvement'
  | 'offer-outside-window'
  | 'offer-not-an-improvement'
  | 'no-time-in-window'
  | 'ambiguous-existing-booking'
  | 'already-attempted'
  | 'no-eligible-guests'
  | 'partial-party'
  | 'overlaps-plans';

export type ModifyOutcome =
  | { status: 'modified'; booking: LLMP; from: ParkTime; to: ParkTime }
  | { status: 'skipped'; reason: ModifySkipReason; detail?: string }
  | {
      status: 'failed';
      error: string;
      /** The HTTP status, when there was one. */ httpStatus?: number;
      /** How long Disney asked for before the next request, on a 429. */
      retryAfterMs?: number;
      /** Whether the reservation certainly did not move, so a retry is safe. */
      rejected?: boolean;
      /** Dispatched, and no answer came back. Set by the provider, not here. */
      unknown?: boolean;
    };

/**
 * The party's existing Multi Pass reservation for an attraction on a given
 * park day, if any.
 *
 * The date filter is not optional in practice. The itinerary request sends a
 * start date with no end date, so pre-booked selections for later days come
 * back alongside today's -- without this, watching Slinky Dog today could
 * match tomorrow's reservation and try to "improve" it with today's offer.
 * `parkDate` rather than the raw date: a 1am return time belongs to the
 * previous park day.
 */
export function findExistingLL(
  plans: Booking[],
  experienceId: string,
  date: string
): LLMP | undefined {
  return plans.find(
    (booking): booking is LLMP =>
      isLLMP(booking) &&
      booking.facilityId === experienceId &&
      parkDate(booking.start) === date
  );
}

/**
 * The reservation the saved party holds for an attraction on a park day --
 * `'several'` when that does not pick out exactly one.
 *
 * Two people in one party can hold the same attraction at different times.
 * `findExistingLL` answers "the party's reservation" with the first one, and
 * plans are sorted by time, so it always answered with the earlier: asked to
 * move a 2:05 pm Big Thunder up, a search set out to beat the 9:10 am one
 * somebody else held, and could never find a time that counted. The owner's
 * choice is that the saved party decides. A reservation belongs to it when any
 * of its guests is in the party; with no party saved, every guest is in it.
 * When that still leaves more than one, the answer is `'several'` -- held, so
 * nothing books a duplicate, and not one of them, so nothing moves a
 * reservation nobody picked.
 *
 * A spent reservation -- every guest redeemed, so the parser kept no one -- is
 * counted only when nothing live belongs to the party. It cannot be
 * attributed, so it must not make a live one ambiguous; but it is still this
 * attraction held today, and reading it as held keeps the old, safe answer
 * (unmodifiable, so skipped) instead of booking a second one on a guess.
 */
export function findPartyLL(
  plans: Booking[],
  experienceId: string,
  date: string,
  partyIds: Iterable<string>
): LLMP | 'several' | undefined {
  const party = new Set(partyIds);
  const all = plans.filter(
    (booking): booking is LLMP =>
      isLLMP(booking) &&
      booking.facilityId === experienceId &&
      parkDate(booking.start) === date
  );
  const live = all.filter(
    booking =>
      booking.guests.length > 0 &&
      (party.size === 0 || booking.guests.some(guest => party.has(guest.id)))
  );
  if (live.length > 1) return 'several';
  if (live.length === 1) return live[0];
  return all.find(booking => booking.guests.length === 0);
}

/**
 * The same reservation, in plans read after it was opened: same attraction,
 * same park day, and the same reservation id or one of its entitlements.
 *
 * A search opened on one reservation must follow that one. Matching on the
 * attraction alone drifted to another guest's reservation for the same ride,
 * and a search then measured -- and would have moved -- the wrong one. The
 * entitlements survive a change of time, which is what lets this find the
 * reservation again after a move.
 */
export function findSameReservation(
  plans: Booking[],
  original: LLMP
): LLMP | undefined {
  const entitlements = new Set(original.guests.map(g => g.entitlementId));
  return plans.find(
    (plan): plan is LLMP =>
      isLLMP(plan) &&
      plan.facilityId === original.facilityId &&
      parkDate(plan.start) === parkDate(original.start) &&
      (plan.id === original.id ||
        plan.guests.some(guest => entitlements.has(guest.entitlementId)))
  );
}

/**
 * Minutes earlier `candidate` is than `current`. Negative means later.
 *
 * `ParkTime.valueOf()` measures from a 4am day start, so an evening booking
 * and an after-midnight one still compare in the right direction.
 */
export function improvementMinutes(
  current: ParkTime,
  candidate: ParkTime
): number {
  return (+current - +candidate) / 60;
}

/** A return window the user named, on either side or both. */
export function hasWindow(target: {
  after?: ParkTime;
  before?: ParkTime;
}): boolean {
  return !!(target.after || target.before);
}

/**
 * The bar for a move that is already inside the window, or has no window.
 *
 * A named window is a time the user asked for, so once the pass sits inside
 * it the bar is one minute, the same as a search that named a slot. Without
 * a window the unattended ten-minute default still applies. An explicit bar
 * on the target wins either way, still clamped by `improvementBar`.
 */
export function modifyBar(target: {
  after?: ParkTime;
  before?: ParkTime;
  minImprovementMinutes?: number;
}): number {
  if (hasWindow(target) && target.minImprovementMinutes === undefined) {
    return MIN_TARGETED_IMPROVEMENT_MINUTES;
  }
  return improvementBar(target);
}

/**
 * Whether trading `held` for `candidate` is the move this target asked for.
 *
 * Outside the window, landing inside is the improvement, whichever direction
 * that is: a 9:00 return is not "better" than 4:00 when the window is
 * 4:00–6:00. Inside the window, or with no window at all, only an earlier
 * time that clears the bar counts, and a time outside the window never does.
 */
export function moveIsWanted(
  target: WatchTarget,
  held: ParkTime,
  candidate: ParkTime,
  bar = modifyBar(target)
): boolean {
  if (!inWindow(candidate, target)) return false;
  if (hasWindow(target) && !inWindow(held, target)) return true;
  return improvementMinutes(held, candidate) >= bar;
}

/** "4:00 PM–6:00 PM", or the one bound the user set. */
export function windowLabel(target: {
  after?: ParkTime;
  before?: ParkTime;
}): string | undefined {
  if (target.after && target.before) {
    return `${formatTime(target.after)}–${formatTime(target.before)}`;
  }
  if (target.after) return `after ${formatTime(target.after)}`;
  if (target.before) return `before ${formatTime(target.before)}`;
  return undefined;
}

export type ModifyPlan =
  | { action: 'ask'; time: ParkTime; entering: boolean }
  | {
      action: 'skip';
      reason:
        | 'no-time-in-window'
        | 'not-an-improvement'
        | 'offer-outside-window';
    };

/**
 * What to ask Disney for, before an offer is spent.
 *
 * The tipboard's earliest time is often before a later window. Asking for
 * that time would book outside the window, so the request names the window's
 * start instead, and Disney's offer is the earliest return it will give from
 * there. When the earliest advertised time is already inside, that time is
 * the one to ask for. When nothing advertised can sit in the window, there
 * is nothing to ask.
 */
export function planModify(
  target: WatchTarget,
  held: ParkTime,
  advertised: ParkTime,
  bar = modifyBar(target)
): ModifyPlan {
  if (!hasWindow(target)) {
    if (!inWindow(advertised, target)) {
      return { action: 'skip', reason: 'offer-outside-window' };
    }
    if (improvementMinutes(held, advertised) < bar) {
      return { action: 'skip', reason: 'not-an-improvement' };
    }
    return { action: 'ask', time: advertised, entering: false };
  }
  const outside = !inWindow(held, target);
  if (outside) {
    if (inWindow(advertised, target)) {
      return { action: 'ask', time: advertised, entering: true };
    }
    if (
      target.after &&
      +advertised < +target.after &&
      (!target.before || +target.after <= +target.before)
    ) {
      return { action: 'ask', time: target.after, entering: true };
    }
    return { action: 'skip', reason: 'no-time-in-window' };
  }
  if (
    !inWindow(advertised, target) ||
    improvementMinutes(held, advertised) < bar
  ) {
    return inWindow(advertised, target)
      ? { action: 'skip', reason: 'not-an-improvement' }
      : { action: 'skip', reason: 'no-time-in-window' };
  }
  return { action: 'ask', time: advertised, entering: false };
}

/**
 * Whether an advertised time is worth trying to modify to, before spending
 * any request.
 */
export function shouldModify(
  target: WatchTarget,
  existing: LLMP | undefined,
  candidateTime: ParkTime,
  ledger: Pick<AutoBookLedger, 'hasAttempted'>,
  minImprovementMinutes = modifyBar(target)
): { ok: true; existing: LLMP } | { ok: false; reason: ModifySkipReason } {
  // bookThenMove implies moving.
  if (!target.autoModify && !target.bookThenMove) {
    return { ok: false, reason: 'not-enabled' };
  }
  if (!existing) return { ok: false, reason: 'no-existing-booking' };
  // Redemption state, park-hopping rules and Disney's own flags can all make a
  // reservation fixed; the API would reject the attempt anyway.
  if (!existing.modifiable) return { ok: false, reason: 'not-modifiable' };
  if (ledger.hasAttempted(target.experienceId, 'modify')) {
    return { ok: false, reason: 'already-attempted' };
  }
  if (!inWindow(candidateTime, target)) {
    return { ok: false, reason: 'offer-outside-window' };
  }
  if (
    !moveIsWanted(
      target,
      existing.start.time,
      candidateTime,
      minImprovementMinutes
    )
  ) {
    return { ok: false, reason: 'not-an-improvement' };
  }
  return { ok: true, existing };
}

/**
 * What Disney itself says is held, as of the offer -- or nothing, if the offer
 * did not say.
 *
 * The offer response carries Disney's own view at the moment the offer was
 * made, which is the freshest thing available and costs no extra request.
 * Matched first on the existing item's reservation/entitlement id. A single
 * unidentified same-facility item remains a compatibility fallback for older
 * payloads; identified mismatches or multiple rows are ambiguous because split
 * parties can hold the same attraction at different times.
 *
 * Undefined when it is not. The decision may fall back to the caller's
 * snapshot, but the user-facing mutation record must not present a stale
 * snapshot as something the offer itself established.
 */
function matchingOfferItems(
  offer: Pick<Offer<LLMP>, 'itinerary'>,
  held: Pick<LLMP, 'id' | 'facilityId' | 'guests'>
) {
  return offer.itinerary.filter(item => item.facilityId === held.facilityId);
}

export function offerBaseline(
  offer: Pick<Offer<LLMP>, 'itinerary'>,
  held: Pick<LLMP, 'id' | 'facilityId' | 'guests'>
): ParkTime | undefined {
  const matches = matchingOfferItems(offer, held);
  // Every id is stripped before it is compared, on both sides. The three that
  // meet here arrive in different shapes from different services: `held.id` is
  // already bare (`itinerary.ts` strips what it publishes), `entitlementId` is
  // passed through raw, and the offerset's `EXISTING_ITEM.id` is raw too. A
  // decorated id on either side could therefore never equal a bare one, and
  // because the check below is fail-closed, that silently refuses every move
  // while every test that uses a bare fixture id still passes.
  // Filtered before stripping, and not only for the types' sake: a swap victim
  // reaches here with guests carrying no entitlement id at all, and the set
  // this replaced tolerated `undefined` because it never touched what it held.
  const reservationIds = new Set(
    [held.id, ...held.guests.map(guest => guest.entitlementId)]
      .filter((id): id is string => typeof id === 'string')
      .map(typelessId)
  );
  const identified = matches.find(
    item => item.id !== undefined && reservationIds.has(typelessId(item.id))
  );
  if (identified) return identified.startTime;
  // A single *unidentified* same-attraction row is the compatibility fallback
  // for older payloads. An identified row belonging to somebody else is not:
  // it proves a split-party reservation is present without identifying the
  // one being changed. With either that case or two rows, guessing would let
  // one reservation stand in for the other in the "never trade down" check.
  return matches.length === 1 && matches[0]!.id === undefined
    ? matches[0]!.startTime
    : undefined;
}

/**
 * The return time to *decide* against: Disney's view where it gave one, and the
 * caller's snapshot where it did not.
 *
 * "Never trade down" is only as good as the time it compares against, and plans
 * are polled every tenth tick -- around seven and a half minutes apart at the
 * idle cadence, and these helpers are what move the reservation in between. So
 * the snapshot could name a return time nobody held any more, and the
 * comparison was then against fiction: a genuinely better offer reading as a
 * downgrade and being refused, or in the mirror case a worse one reading as a
 * gain and being taken.
 *
 * Falling back to the snapshot is right *here*. Absence probably means the
 * reservation is genuinely gone, but if Disney ever omits the item under
 * modification instead, refusing would stop every move working, and that is the
 * more expensive way to be wrong.
 *
 * It is not reported as the offer's own baseline, which is why
 * `onCommitting` uses `offerBaseline` instead. Quarantine now clears only on
 * the exact requested destination, but its explanation should still distinguish
 * what Disney vouched for from what came from an older Plans snapshot.
 */
export function commitBaseline(
  offer: Pick<Offer<LLMP>, 'itinerary'>,
  held: Pick<LLMP, 'id' | 'facilityId' | 'guests' | 'start'>
): ParkTime | undefined {
  const fromOffer = offerBaseline(offer, held);
  if (fromOffer) return fromOffer;
  // No same-attraction row can mean Disney omitted the reservation under
  // change, so retain the established snapshot fallback. A same-attraction row
  // that could not be matched is different: it proves a split-party ambiguity,
  // and the snapshot is exactly what this second check exists to distrust.
  return matchingOfferItems(offer, held).length === 0
    ? held.start.time
    : undefined;
}

export interface AutoModifyDeps {
  /** LLClient.offer bound with the existing booking, so it hits /mod. */
  createModifyOffer: (
    experience: OfferExperience,
    guests: Guest[],
    booking: LLMP
  ) => Promise<Offer<LLMP>>;
  /** LLClient.book -- routes to modify() when the offer carries a booking. */
  /**
   * Whether the action is still wanted, asked immediately before committing.
   *
   * Generating an offer is a round trip, and the caller's guards were all
   * evaluated before it. Turning autopilot off, changing the day, pausing the
   * attraction or switching this action off during that window left the
   * booking to go through on a plan that no longer existed. This is the last
   * gate before an entitlement is spent, so it is asked last.
   *
   * Receives the offer's *real* return time, which is the only one worth
   * validating: the tipboard advertises a time, the offer can come back with
   * a later one, and a window narrowed while the offer was in flight has to
   * be judged against what would actually be booked.
   *
   * Optional: callers that have nothing to re-check may omit it.
   */
  stillWanted?: (returnTime: ParkTime) => boolean;
  book: (offer: Offer<LLMP>, control?: RequestControl) => Promise<LLMP>;
  /** Build transport control after every offer guard has passed. */
  requestControl?: (change: {
    from?: ParkTime;
    to: ParkTime;
  }) => RequestControl;
  guests: Guests;
  ledger: BookLedger;
  minImprovementMinutes?: number;
  /** Optional; when it reports a clash, the move is abandoned. */
  clashes?: ClashCheck;
  /**
   * Whether the party the offer actually covers is acceptable.
   *
   * The same re-check `attemptAutoBook` makes, for the same reason: the guards
   * upstream run on a cached eligibility prediction, and Disney can return an
   * offer covering fewer guests than that. It was wired to booking only, so
   * "whole party only" -- whose own wording promises autopilot "will not book,
   * move, or swap unless everyone in your party is eligible" -- let a move or a
   * swap split the group it exists to keep together.
   *
   * Optional, and only passed when the setting is on.
   */
  partyIsAcceptable?: (guests: Guests) => boolean;
  /**
   * What the request is about to do, reported at the instant it goes out.
   *
   * `from` is the reservation's return time as the *offer* reported it, and is
   * absent when the offer did not name it -- deliberately, because the caller's
   * snapshot is not something the offer vouched for. `to` is the exact time
   * being committed to and the only automatic Plans evidence for a modify.
   *
   * With a controlled request this is called by `ApiClient` after sensor
   * generation, on the last instruction before the fetch starts. Without one
   * it falls back to immediately before `book()` for legacy callers.
   */
  onCommitting?: (change: { from?: ParkTime; to: ParkTime }) => void;
  /**
   * Move an offer that came back outside the window onto a slot inside it.
   *
   * The generate call answers with one time, often earlier than the window
   * even when the request named the window's start. The caller lists that
   * offer's slots and returns it retargeted at the earliest one inside the
   * window, or undefined when none is.
   */
  shiftIntoWindow?: (offer: Offer<LLMP>) => Promise<Offer<LLMP> | undefined>;
}

/**
 * Try to move an existing reservation to a better time.
 *
 * The guard that matters more here than anywhere else: the modify offer that
 * comes back can carry a *different* time than the tipboard advertised, and
 * it can be later than the reservation already held. Booking that would
 * actively make the day worse -- trading an 11am return for a 7pm one -- which
 * is a failure mode plain booking does not have. So the offer's real time is
 * re-checked for both the window and the improvement threshold before
 * anything is committed.
 *
 * Attempts share the booking ledger, so a move already in flight, or one
 * whose outcome was never learned, is not sent again. A move Disney confirmed
 * gives that lock back: Autopilot keeps moving the reservation earlier when a
 * better time opens, and the improvement bar is what stops it thrashing.
 */
export async function attemptAutoModify(
  target: WatchTarget,
  experience: OfferExperience,
  existing: LLMP | undefined,
  candidateTime: ParkTime,
  {
    createModifyOffer,
    book,
    stillWanted,
    guests,
    ledger,
    minImprovementMinutes = modifyBar(target),
    clashes,
    partyIsAcceptable,
    onCommitting,
    requestControl,
    shiftIntoWindow,
  }: AutoModifyDeps
): Promise<ModifyOutcome> {
  const allowed = shouldModify(
    target,
    existing,
    candidateTime,
    ledger,
    minImprovementMinutes
  );
  if (!allowed.ok) {
    return {
      status: 'skipped',
      reason: allowed.reason,
      ...(allowed.reason === 'not-an-improvement'
        ? { detail: formatTime(candidateTime) }
        : {}),
    };
  }
  if (guests.eligible.length === 0) {
    return { status: 'skipped', reason: 'no-eligible-guests' };
  }

  try {
    let offer = await createModifyOffer(
      experience,
      guests.eligible,
      allowed.existing
    );
    if (!inWindow(offer.start.time, target) && shiftIntoWindow) {
      const shifted = await shiftIntoWindow(offer);
      if (!shifted || !inWindow(shifted.start.time, target)) {
        return { status: 'skipped', reason: 'offer-outside-window' };
      }
      offer = shifted;
    }
    const to = offer.start.time;

    // The decision baseline. The mutation record below separately reports only
    // the offer's own view, so its explanation never invents a `from` value.
    const from = commitBaseline(offer, allowed.existing);
    if (!from) {
      return { status: 'skipped', reason: 'ambiguous-existing-booking' };
    }

    if (offer.guests.eligible.length === 0) {
      return { status: 'skipped', reason: 'no-eligible-guests' };
    }
    // The party the offer would commit, not the eligibility the guards ran on.
    if (partyIsAcceptable && !partyIsAcceptable(offer.guests)) {
      return { status: 'skipped', reason: 'partial-party' };
    }
    if (!inWindow(to, target)) {
      return { status: 'skipped', reason: 'offer-outside-window' };
    }
    // Inside the window, never trade to a later time. Outside it, a later
    // time that lands in the window is the move that was asked for.
    if (!moveIsWanted(target, from, to, minImprovementMinutes)) {
      return {
        status: 'skipped',
        reason: 'offer-not-an-improvement',
        detail: formatTime(to),
      };
    }
    // An earlier time that lands on top of dinner is not an improvement.
    if (clashes?.(to, offer.itinerary, allowed.existing)) {
      return { status: 'skipped', reason: 'overlaps-plans' };
    }

    // Marked before committing: a timed-out modify may still have applied, and
    // re-running it could move a reservation twice.
    if (stillWanted && !stillWanted(to)) {
      return { status: 'skipped', reason: 'no-longer-wanted' };
    }
    const change = { from: offerBaseline(offer, allowed.existing), to };
    const built = requestControl?.(change);
    const control = withAttemptDispatch(
      built,
      () => ledger.markAttempted(target.experienceId, 'modify'),
      () => onCommitting?.(change)
    );
    const booking = await book(offer, control);
    ledger.markBooked();
    // The sighting the next plans poll would have supplied, and that poll can
    // be ten ticks away: a pass cancelled before it kept its move lock. See
    // `markMoved`.
    ledger.markMoved(target.experienceId);
    return { status: 'modified', booking, from, to };
  } catch (error) {
    if (error instanceof OfferError) {
      return { status: 'skipped', reason: 'no-eligible-guests' };
    }
    console.error(error);
    return {
      status: 'failed',
      error: error instanceof Error ? error.message : String(error),
      // Carried out rather than left inside the message: a refusal is told
      // apart from an ordinary failure by its status, and reading that back
      // out of a formatted string would be guesswork.
      httpStatus: (error as { response?: { status?: number } })?.response
        ?.status,
      retryAfterMs: (error as { response?: { retryAfterMs?: number } })
        ?.response?.retryAfterMs,
      rejected: actionWasRejected(error),
    };
  }
}
