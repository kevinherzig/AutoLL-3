import { Booking } from '@/api/itinerary';
import { MOD_OFFER_PATH } from '@/api/ll';
import { ILL_ALERT, betterIllMessage } from '@/autopilot/ill';
import { saveProbe } from '@/autopilot/illProbe';
import { RideCheck } from '@/autopilot/rideStatus';
import { DEFAULT_SETTINGS, saveSettings } from '@/autopilot/storage';
import { PollerStatus } from '@/autopilot/usePoller';
import { WatchTarget, saveWatchList } from '@/autopilot/watchlist';
import { AutopilotState, BookingLogEntry } from '@/contexts/AutopilotContext';
import { ParkTime, modifyDate, parkDate } from '@/datetime';
import { PARTY_IDS_KEY } from '@/hooks/useSavedParty';
import kvdb from '@/kvdb';
import { BOOKING_DATE_KEY, HOME_TAB_KEY, PARK_KEY } from '@/storageNamespace';

import {
  DEFAULT_SCRIPT,
  IDS,
  Script,
  ak,
  ep,
  hs,
  inMinutes,
  llmp,
  llsp,
  mickey,
  minnie,
  mk,
  parkPass,
  seedPlans,
  sortPlans,
  wdw,
} from './fakes/world';
import { ScreenName } from './screens';

export interface Scenario {
  id: string;
  title: string;
  /** What to look at, and what to do. */
  blurb: string;
  script: Script;
  /** Storage to seed after the reset, before the app mounts. */
  seed?: () => void;
  /**
   * A fixed Autopilot state laid over the real provider's, for the states a
   * fake tipboard cannot produce on cue: bursting at a drop, stopped, spent.
   * The controls on such a screen act on the real provider underneath, so
   * they will not visibly change what is shown.
   */
  autopilot?: Partial<AutopilotState>;
  /** A screen to open once plans have loaded. */
  screen?: ScreenName;
  /** The Home tab to land on; Today unless a scenario is about another. */
  tab?: 'Today' | 'LL' | 'Times' | 'Plans' | 'NextLL';
  /** Open the pocket lock screen as soon as the harness mounts. */
  pocket?: boolean;
  /** What the party holds, when it is not the usual two passes and lunch. */
  plans?: () => Booking[];
}

const nameOf = (id: string) => wdw.experience(id).name;

function target(
  id: string,
  extra: Partial<WatchTarget> = {},
  date = parkDate()
): WatchTarget {
  return { experienceId: id, name: nameOf(id), parkId: mk.id, date, ...extra };
}

/** A day's plan: one to book, one to move, one held back, one for another park. */
function dayPlan(date = parkDate()): WatchTarget[] {
  return [
    target(
      IDS.spaceMountain,
      {
        autoBook: true,
        rank: 1,
        after: inMinutes(-30),
        before: inMinutes(240),
      },
      date
    ),
    target(IDS.hauntedMansion, { autoModify: true, rank: 2 }, date),
    target(IDS.jungleCruise, { autoBook: true, paused: true }, date),
    { ...target(IDS.slinkyDog, { autoBook: true }, date), parkId: hs.id },
  ];
}

/** Magic Kingdom, the LL tab, and a party of three, for every scenario. */
function seedCommon() {
  kvdb.setDaily(PARK_KEY, mk.id);
  kvdb.set(HOME_TAB_KEY, 'Today');
  kvdb.set(PARTY_IDS_KEY, ['mickey', 'minnie', 'pluto']);
}

const armed = dayPlan();

const watchingRides: [string, string, boolean][] = [
  ['411499845', 'Booked · watching for better', true],
  ['412577054', 'No availability', false],
  ['80010199', 'No availability', false],
  ['19497835', 'No availability', false],
  ['80010191', 'No availability', false],
  ['80010152', 'No availability', false],
  ['107785', 'No availability', false],
  ['80010180', 'No availability', false],
  ['207395', 'No availability', false],
];

function watchingTargets(): WatchTarget[] {
  return watchingRides.map(([id, , ill], index) =>
    target(
      id,
      { rank: index + 1, ...(ill ? { ill: true } : { autoBook: true }) },
      parkDate()
    )
  );
}

function watchingAutopilot(): Partial<AutopilotState> {
  const targets = watchingTargets().map(item => ({ ...item, parkId: ep.id }));
  return {
    ...running,
    status: { mode: 'idle', consecutiveFailures: 0, polls: 33 },
    targets,
    targetsHere: targets,
    isWatched: id => targets.some(item => item.experienceId === id),
    rideChecks: Object.fromEntries(
      watchingRides.map(([id, message]) => [
        id,
        {
          experienceId: id,
          name: wdw.experience(id).name,
          at: new ParkTime(12, 3),
          message,
          level: 'info' as const,
          checks: 33,
        },
      ])
    ),
  };
}

const bursting: PollerStatus = {
  mode: 'burst',
  consecutiveFailures: 0,
  polls: 57,
  target: inMinutes(2),
  secondsToTarget: 95,
  lastCycleMs: 412,
  averageCycleMs: 498,
};

const log: BookingLogEntry[] = [
  {
    name: nameOf(IDS.hauntedMansion),
    at: inMinutes(-12),
    status: 'modified',
    fromTime: inMinutes(60),
    returnTime: inMinutes(20),
    reason: 'forty minutes sooner, inside the window',
  },
  {
    name: nameOf(IDS.spaceMountain),
    at: inMinutes(-40),
    status: 'failed',
    detail: 'Network request failed (403 offer)',
  },
];

/** The static picture of a busy morning. */
const running: Partial<AutopilotState> = {
  enabled: true,
  status: bursting,
  targets: armed,
  targetsHere: armed.filter(t => t.parkId === mk.id),
  isWatched: id => armed.some(t => t.experienceId === id),
  bookingLog: log,
  bookedCount: 1,
  notifications: 'granted',
  lastHit: {
    experienceId: IDS.spaceMountain,
    name: nameOf(IDS.spaceMountain),
    returnTime: inMinutes(35),
  },
  skipCounts: { 'offer-outside-window': 3, 'tier-hold': 1, 'partial-party': 2 },
};

const idle: PollerStatus = {
  ...bursting,
  mode: 'idle',
  target: undefined,
  secondsToTarget: undefined,
};

/**
 * Single LL watches sit at the end, with worse ranks than the Multi Passes,
 * so a status list that only sorts by rank would bury them.
 */
function illFirstPlan(): WatchTarget[] {
  return [
    target(IDS.spaceMountain, { autoBook: true, rank: 1 }),
    target(IDS.hauntedMansion, { autoModify: true, rank: 2 }),
    target(IDS.jungleCruise, { autoBook: true, paused: true, rank: 3 }),
    target('80010110', { autoBook: true, rank: 4 }),
    target('80010114', { autoBook: true, rank: 5 }),
    target('80010176', { autoBook: true, rank: 6 }),
    target(IDS.mineTrain, { ill: true, rank: 99 }),
    target(IDS.tron, { ill: true, rank: 8 }),
  ];
}

function bookedSinglePlans(): Booking[] {
  return sortPlans([...seedPlans(), llsp(IDS.mineTrain, inMinutes(100))]);
}

function betterTimeMessage(): string {
  return betterIllMessage(nameOf(IDS.mineTrain), inMinutes(40), inMinutes(100));
}

function betterTimeAutopilot(): Partial<AutopilotState> {
  const plan = [
    target(IDS.spaceMountain, { autoBook: true, rank: 1 }),
    target(IDS.mineTrain, { ill: true, rank: 9 }),
  ];
  return {
    ...running,
    targets: plan,
    targetsHere: plan,
    isWatched: id => plan.some(item => item.experienceId === id),
    status: { ...idle, mode: 'approach', polls: 3 },
    rideChecks: {
      [IDS.mineTrain]: {
        experienceId: IDS.mineTrain,
        name: nameOf(IDS.mineTrain),
        at: inMinutes(-1),
        message: betterTimeMessage(),
        level: 'info',
        checks: 2,
      },
    },
  };
}

function illFirstAutopilot(): Partial<AutopilotState> {
  const plan = illFirstPlan();
  return {
    ...running,
    targets: plan,
    targetsHere: plan,
    isWatched: id => plan.some(item => item.experienceId === id),
    status: {
      ...idle,
      mode: 'approach',
      polls: 4,
    },
    rideChecks: {
      [IDS.mineTrain]: {
        experienceId: IDS.mineTrain,
        name: nameOf(IDS.mineTrain),
        at: inMinutes(-1),
        message: `${ILL_ALERT} · $12`,
        level: 'info',
        checks: 2,
      },
    },
  };
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'off',
    title: 'Off, nothing watched',
    blurb:
      'Today with two held Lightning Lanes, lunch and an empty plan; the LL tab has the tipboard. The real engine runs against the fakes.',
    script: DEFAULT_SCRIPT,
    seed: seedCommon,
  },
  {
    id: 'tipboard',
    title: 'The LL tab',
    blurb: 'The tipboard as the LL tab shows it, with two passes booked.',
    script: DEFAULT_SCRIPT,
    seed: seedCommon,
    tab: 'LL',
  },
  {
    id: 'configure',
    title: 'Configure, three targets',
    blurb:
      'The setup screen: safeguards, a card per watched attraction, and the list to add from.',
    script: DEFAULT_SCRIPT,
    seed: () => {
      seedCommon();
      saveWatchList(dayPlan());
    },
    screen: 'configure',
  },
  {
    id: 'live',
    title: 'Live engine',
    blurb:
      'Three targets saved. Turn Autopilot on: Space Mountain comes back into stock after three checks and gets booked, and Haunted Mansion, held an hour out, has a time forty minutes sooner on offer, so it moves. The idle cadence is 45 s, so give it a minute.',
    script: { ...DEFAULT_SCRIPT, restockAfterPolls: 3 },
    seed: () => {
      seedCommon();
      saveWatchList(dayPlan());
    },
  },
  {
    id: 'per-ride',
    title: 'One status line per ride',
    blurb:
      'Autopilot is checking. Each watched ride has its own latest outcome; the cadence and local timing stay once, above the list. Jungle Cruise has not been checked yet.',
    script: DEFAULT_SCRIPT,
    seed: seedCommon,
    autopilot: {
      ...running,
      status: {
        ...bursting,
        mode: 'approach',
        polls: 3,
        refillWindow: { start: inMinutes(-30), end: inMinutes(90) },
        target: undefined,
        secondsToTarget: undefined,
      },
      rideChecks: {
        [IDS.spaceMountain]: {
          experienceId: IDS.spaceMountain,
          name: nameOf(IDS.spaceMountain),
          at: inMinutes(-1),
          message: 'Skipped: the time was not enough better to move for',
          level: 'info',
          checks: 3,
        },
        [IDS.hauntedMansion]: {
          experienceId: IDS.hauntedMansion,
          name: nameOf(IDS.hauntedMansion),
          at: inMinutes(-2),
          message: 'Moved to a return 40 min sooner',
          level: 'info',
          checks: 3,
        },
      } satisfies Record<string, RideCheck>,
    },
  },
  {
    id: 'ill-setup',
    title: 'Single LL setup',
    blurb:
      'Configure with Seven Dwarfs Mine Train watched as a Single Lightning Lane, a return window and a max price, and TRON still available to add. Alert only.',
    script: { ...DEFAULT_SCRIPT, ill: true },
    seed: () => {
      seedCommon();
      saveWatchList([
        target(IDS.mineTrain, {
          ill: true,
          maxPrice: 15,
          after: inMinutes(-30),
          before: inMinutes(180),
        }),
      ]);
    },
    screen: 'configure',
  },
  {
    id: 'ill-alert',
    title: 'Single LL alert',
    blurb:
      'Today while a Single Lightning Lane watch is available. The line says to buy it in the Disney app. Nothing is booked.',
    script: { ...DEFAULT_SCRIPT, ill: true },
    seed: seedCommon,
    autopilot: {
      ...running,
      targets: [target(IDS.mineTrain, { ill: true, rank: 1 })],
      targetsHere: [target(IDS.mineTrain, { ill: true, rank: 1 })],
      isWatched: id => id === IDS.mineTrain,
      bookingLog: [
        {
          name: nameOf(IDS.mineTrain),
          at: inMinutes(-1),
          status: 'ill',
          detail: '$12',
          returnTime: inMinutes(40),
        },
      ],
      status: { ...idle, polls: 2 },
      rideChecks: {
        [IDS.mineTrain]: {
          experienceId: IDS.mineTrain,
          name: nameOf(IDS.mineTrain),
          at: inMinutes(-1),
          message: `${ILL_ALERT} · $12`,
          level: 'info',
          checks: 2,
        },
      } satisfies Record<string, RideCheck>,
    },
  },
  {
    id: 'ill-first',
    title: 'Single LL first on Today',
    blurb:
      'Seven Dwarfs and TRON are Single LL watches with worse ranks than the Multi Passes. The status list still shows them first. The plan below stays in rank order.',
    script: { ...DEFAULT_SCRIPT, ill: true },
    seed: seedCommon,
    autopilot: illFirstAutopilot(),
  },
  {
    id: 'ill-better-setup',
    title: 'Booked Single LL, watch for earlier',
    blurb:
      'Seven Dwarfs is already booked. Configure offers a window and a minimum improvement. Nothing here changes the reservation.',
    script: { ...DEFAULT_SCRIPT, ill: true },
    plans: bookedSinglePlans,
    seed: () => {
      seedCommon();
      saveWatchList([
        target(IDS.mineTrain, {
          ill: true,
          rank: 9,
          before: inMinutes(80),
        }),
      ]);
      saveProbe({
        at: new Date(Date.now() - 60_000).toISOString(),
        path: MOD_OFFER_PATH,
        name: nameOf(IDS.mineTrain),
        targetedTimeSource: 'tipboard-next',
        request: {
          date: parkDate(),
          parkId: mk.id,
          guestIds: ['guest-1'],
          targetedTime: '13:20:00',
          ignoredBookedExperienceIds: null,
          experienceId: IDS.mineTrain,
          originalExperienceId: IDS.mineTrain,
          originalEntitlementIds: ['entitlement-1'],
        },
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: '{"offerType":"SAMPLE","priceDifference":null,"note":"redacted harness sample"}',
      });
    },
    screen: 'configure',
  },
  {
    id: 'window-move',
    title: 'Move into a later window',
    blurb:
      'Space Mountain is held at 9:00 and the return window is 4:00–6:00 PM. Today says it is moving into that window. The window is set on Configure, Return between.',
    script: DEFAULT_SCRIPT,
    plans: () => sortPlans([llmp(IDS.spaceMountain, new ParkTime(9))]),
    seed: () => {
      seedCommon();
      saveWatchList([
        {
          experienceId: IDS.spaceMountain,
          name: nameOf(IDS.spaceMountain),
          parkId: mk.id,
          date: parkDate(),
          autoModify: true,
          after: new ParkTime(16),
          before: new ParkTime(18),
          rank: 1,
        },
      ]);
    },
    autopilot: (() => {
      const plan = [
        {
          experienceId: IDS.spaceMountain,
          name: nameOf(IDS.spaceMountain),
          parkId: mk.id,
          date: parkDate(),
          autoModify: true,
          after: new ParkTime(16),
          before: new ParkTime(18),
          rank: 1,
        },
      ];
      return {
        ...running,
        targets: plan,
        targetsHere: plan,
        isWatched: (id: string) => plan.some(item => item.experienceId === id),
        status: { ...idle, mode: 'approach' as const, polls: 2 },
        rideChecks: {
          [IDS.spaceMountain]: {
            experienceId: IDS.spaceMountain,
            name: nameOf(IDS.spaceMountain),
            at: new ParkTime(9, 5),
            message: 'Moving into your 4:00 PM–6:00 PM window',
            level: 'info' as const,
            checks: 2,
          },
        },
      };
    })(),
  },
  {
    id: 'original-booking',
    title: 'A never-modified booking still says who was ineligible',
    blurb:
      'Animal Kingdom, today. Everest got past eligibility. Safaris still has someone Disney will not move, and the line names that guest.',
    script: DEFAULT_SCRIPT,
    plans: () =>
      sortPlans([
        llmp('26068', new ParkTime(8, 20)),
        llmp('80010157', new ParkTime(14)),
      ]),
    seed: () => {
      seedCommon();
      kvdb.setDaily(PARK_KEY, ak.id);
      saveWatchList([
        {
          experienceId: '26068',
          name: 'Expedition Everest',
          parkId: ak.id,
          date: parkDate(),
          autoModify: true,
          rank: 1,
        },
        {
          experienceId: '80010157',
          name: 'Kilimanjaro Safaris',
          parkId: ak.id,
          date: parkDate(),
          autoModify: true,
          rank: 2,
        },
      ]);
    },
    autopilot: (() => {
      const plan = [
        {
          experienceId: '26068',
          name: 'Expedition Everest',
          parkId: ak.id,
          date: parkDate(),
          autoModify: true,
          rank: 1,
        },
        {
          experienceId: '80010157',
          name: 'Kilimanjaro Safaris',
          parkId: ak.id,
          date: parkDate(),
          autoModify: true,
          rank: 2,
        },
      ];
      const at = new ParkTime(7, 24);
      return {
        ...running,
        targets: plan,
        targetsHere: plan,
        isWatched: (id: string) => plan.some(item => item.experienceId === id),
        status: { ...idle, mode: 'approach' as const, polls: 2 },
        rideChecks: {
          '26068': {
            experienceId: '26068',
            name: 'Expedition Everest',
            at,
            message: 'Skipped: the time was not enough better to move for',
            level: 'info' as const,
            checks: 2,
          },
          '80010157': {
            experienceId: '80010157',
            name: 'Kilimanjaro Safaris',
            at,
            message:
              'Skipped: nobody was eligible — Minnie Mouse: no valid park admission',
            level: 'info' as const,
            checks: 2,
          },
        },
      };
    })(),
  },
  {
    id: 'ill-better',
    title: 'Better Single LL time',
    blurb:
      'The tipboard has a return an hour earlier than the Single LL already held. Today shows it first and says to change it in the Disney app.',
    script: { ...DEFAULT_SCRIPT, ill: true },
    plans: bookedSinglePlans,
    seed: seedCommon,
    autopilot: betterTimeAutopilot(),
  },
  {
    id: 'ill-better-pocket',
    title: 'Better Single LL time on the pocket screen',
    blurb:
      'The booked Single LL stays at the top of the lock screen, marked as watching for a better return.',
    script: { ...DEFAULT_SCRIPT, ill: true },
    plans: bookedSinglePlans,
    seed: seedCommon,
    pocket: true,
    autopilot: betterTimeAutopilot(),
  },
  {
    id: 'ill-pocket',
    title: 'Single LL first on the pocket screen',
    blurb:
      'Six Multi Passes would push the Single LL watches under "+ N more" if the list followed rank. They stay on screen, ahead of the Multi Passes.',
    script: { ...DEFAULT_SCRIPT, ill: true },
    seed: seedCommon,
    pocket: true,
    autopilot: illFirstAutopilot(),
  },
  {
    id: 'pocket',
    title: 'Pocket lock screen',
    blurb:
      'The screen a pocketed phone shows. Park, day, cadence, and each watched ride, with Jungle Cruise still waiting for its first check.',
    script: DEFAULT_SCRIPT,
    seed: seedCommon,
    pocket: true,
    autopilot: {
      ...running,
      status: {
        ...bursting,
        mode: 'approach',
        polls: 3,
        refillWindow: { start: inMinutes(-30), end: inMinutes(90) },
        target: undefined,
        secondsToTarget: undefined,
      },
      rideChecks: {
        [IDS.spaceMountain]: {
          experienceId: IDS.spaceMountain,
          name: nameOf(IDS.spaceMountain),
          at: inMinutes(-1),
          message: 'Skipped: the time was not enough better to move for',
          level: 'info',
          checks: 3,
        },
        [IDS.hauntedMansion]: {
          experienceId: IDS.hauntedMansion,
          name: nameOf(IDS.hauntedMansion),
          at: inMinutes(-2),
          message: 'Moved to a return 40 min sooner',
          level: 'info',
          checks: 3,
        },
      } satisfies Record<string, RideCheck>,
    },
  },
  {
    id: 'watching',
    title: 'Watching list',
    blurb:
      'The pocket list for a morning at EPCOT: a booked Single Pass, two holds, and rides with nothing open.',
    script: DEFAULT_SCRIPT,
    seed: () => {
      seedCommon();
      kvdb.setDaily(PARK_KEY, ep.id);
    },
    pocket: true,
    plans: () => [
      llsp('411499845', new ParkTime(12, 3)),
      llmp('80010199', new ParkTime(19, 15)),
      llmp('19497835', new ParkTime(13, 15)),
    ],
    autopilot: watchingAutopilot(),
  },
  {
    id: 'running',
    title: 'Bursting at a drop (static)',
    blurb:
      'A fixed state: checking rapidly, one move made, one failure, skips counted, a find. Toggles act on the hidden real provider, not on what is shown.',
    script: DEFAULT_SCRIPT,
    seed: seedCommon,
    autopilot: running,
  },
  {
    id: 'stopped',
    title: 'Stopped after errors (static)',
    blurb: 'The poller gave up after five failed checks.',
    script: DEFAULT_SCRIPT,
    seed: seedCommon,
    autopilot: {
      ...running,
      status: {
        mode: 'stopped',
        consecutiveFailures: 5,
        polls: 12,
        lastError: 'Network request failed (no response experiences)',
      },
    },
  },
  {
    id: 'refused',
    title: 'Disney refused a request (static)',
    blurb:
      'A 403 stopped everything, Autopilot and any search. Starting again is allowed; the next 403 stops it all again.',
    script: DEFAULT_SCRIPT,
    seed: seedCommon,
    autopilot: {
      ...running,
      status: {
        ...idle,
        mode: 'stopped',
        stopReason: 'refused',
        lastError: 'Disney refused a request',
      },
    },
  },
  {
    id: 'waiting',
    title: 'Waiting after a 429 (static)',
    blurb:
      'Disney asked Autopilot to slow down: still on and armed, it waits until the time shown and then carries on.',
    script: DEFAULT_SCRIPT,
    seed: seedCommon,
    autopilot: {
      ...running,
      status: {
        ...idle,
        mode: 'waiting',
        waitUntil: Date.now() + 4 * 60_000,
        lastError: 'Disney asked to slow down',
      },
    },
  },
  {
    id: 'dry-run',
    title: 'Dry run',
    blurb:
      'Rehearsal on with three targets saved; the real engine. Turn it on and the log says what it would have done.',
    script: { ...DEFAULT_SCRIPT, restockAfterPolls: 2 },
    seed: () => {
      seedCommon();
      saveWatchList(dayPlan());
      saveSettings({ ...DEFAULT_SETTINGS, dryRun: true });
    },
  },
  {
    id: 'unknown-id',
    title: 'An attraction the build does not know',
    blurb: 'The tipboard lists an id the data file has never heard of.',
    script: { ...DEFAULT_SCRIPT, unknownId: true },
    seed: seedCommon,
  },
  {
    id: 'pretrip',
    title: 'A future date',
    blurb:
      "The booking date is five days out, with a plan saved for it. What Today's pre-trip mode will grow from.",
    script: DEFAULT_SCRIPT,
    seed: () => {
      seedCommon();
      const date = modifyDate(parkDate(), 5);
      kvdb.setDaily(BOOKING_DATE_KEY, date);
      saveWatchList(dayPlan(date));
    },
  },
  {
    id: 'split-party',
    title: 'Two people hold one ride',
    blurb:
      'Mickey holds Haunted Mansion soon and Minnie holds it later. On NextLL, pick Haunted Mansion: with no party saved it says whose is whose and how to choose. Save Minnie alone in Party Selection and it works on hers.',
    script: DEFAULT_SCRIPT,
    plans: () =>
      sortPlans([
        parkPass(mk, parkDate()),
        llmp(IDS.hauntedMansion, inMinutes(20), parkDate(), [mickey]),
        llmp(IDS.hauntedMansion, inMinutes(100), parkDate(), [minnie]),
      ]),
    seed: seedCommon,
    tab: 'NextLL',
  },
  {
    id: 'plancheck',
    title: 'Plan check with blockers',
    blurb:
      "An impossible window, a target that is not on the tipboard, and a window swallowed by lunch's protected time.",
    script: DEFAULT_SCRIPT,
    seed: () => {
      seedCommon();
      saveWatchList([
        target(IDS.spaceMountain, {
          autoBook: true,
          after: inMinutes(120),
          before: inMinutes(60),
        }),
        {
          experienceId: IDS.unknown,
          name: 'Retired Ride',
          parkId: mk.id,
          date: parkDate(),
          autoBook: true,
        },
        target(IDS.hauntedMansion, {
          autoBook: true,
          after: inMinutes(50),
          before: inMinutes(120),
        }),
      ]);
    },
    screen: 'plancheck',
  },
  {
    id: 'timeline',
    title: 'Timeline',
    blurb:
      'Two held passes and lunch beside three windows, one crossing lunch.',
    script: DEFAULT_SCRIPT,
    seed: () => {
      seedCommon();
      saveWatchList(dayPlan());
    },
    screen: 'timeline',
  },
  {
    id: 'activity',
    title: 'Activity (static)',
    blurb: 'The log, the skip counts and a learned drop, on their own screen.',
    script: DEFAULT_SCRIPT,
    seed: seedCommon,
    autopilot: running,
    screen: 'activity',
  },
  {
    id: 'search-earlier',
    title: 'Time Search: an earlier time exists',
    blurb:
      'Find the earliest: the grid has a slot ninety minutes sooner than the held Haunted Mansion, so the search moves there on its own and Plans follows.',
    script: { ...DEFAULT_SCRIPT, grid: 'earlier' },
    seed: seedCommon,
    screen: 'timesearch',
  },
  {
    id: 'search-unlisted',
    title: 'Time Search: a sooner time the grid leaves out',
    blurb:
      "The grid lists nothing sooner than the held Haunted Mansion, as Disney's leaves out a time that would overlap another pass, but the tip board shows one forty minutes sooner. Find the earliest asks for it by name and moves there.",
    script: { ...DEFAULT_SCRIPT, grid: 'same' },
    seed: seedCommon,
    screen: 'timesearch',
  },
  {
    id: 'search-later',
    title: 'Time Search: only later times',
    blurb:
      'Nothing earlier is on offer. Aim for a time an hour after what is held: the move is offered, not taken, until you take it.',
    script: { ...DEFAULT_SCRIPT, grid: 'later' },
    seed: seedCommon,
    screen: 'timesearch',
  },
  {
    id: 'search-unresolved',
    title: 'Time Search: a move that did not come back',
    blurb:
      'The commit gets no response. The search must stop and send you to Plans rather than ask again.',
    script: { ...DEFAULT_SCRIPT, grid: 'earlier', book: 'timeout' },
    seed: seedCommon,
    screen: 'timesearch',
  },
  {
    id: 'search-unconfirmed',
    title: 'Time Search: Plans never catches up',
    blurb:
      'The move succeeds but Plans keeps the old time. After ten settle cycles, about a minute, the search gives up and says so.',
    script: { ...DEFAULT_SCRIPT, grid: 'earlier', plansFollow: false },
    seed: seedCommon,
    screen: 'timesearch',
  },
];

export function findScenario(id: string | null): Scenario {
  return SCENARIOS.find(s => s.id === id) ?? SCENARIOS[0]!;
}
