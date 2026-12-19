import { use, useState } from 'react';

import { Experience } from '@/api/ll';
import {
  MAX_IMPROVEMENT_MINUTES,
  MIN_IMPROVEMENT_MINUTES,
} from '@/autopilot/automodify';
import { DISNEY_APP_URL, heldSinglePasses } from '@/autopilot/ill';
import { WatchTarget, targetActs } from '@/autopilot/watchlist';
import Button from '@/components/Button';
import { Time } from '@/components/Time';
import { IllProbeButton, IllProbeLog } from '@/components/ll/IllProbe';
import AutopilotContext from '@/contexts/AutopilotContext';
import BookingDateContext from '@/contexts/BookingDateContext';
import ExperiencesContext from '@/contexts/ExperiencesContext';
import ParkContext from '@/contexts/ParkContext';
import PlansContext from '@/contexts/PlansContext';
import { ParkTime } from '@/datetime';

const bound = (time?: ParkTime) => (time ? String(time).slice(0, 5) : '');

/**
 * Watches for paid Single Lightning Lanes.
 *
 * Alert only. Nothing here buys, holds, checks out, or changes a reservation.
 * A pass the party already holds can be watched for an earlier return; the
 * change itself stays in the Disney app.
 */
export default function IllWatch({ filterText }: { filterText: string }) {
  const { experiences } = use(ExperiencesContext);
  const { plans } = use(PlansContext);
  const { park } = use(ParkContext);
  const { bookingDate } = use(BookingDateContext);
  const {
    targetsHere,
    watchIll,
    stopIll,
    setIllMaxPrice,
    setIllImprovement,
    setTargetWindow,
  } = use(AutopilotContext);
  const needle = filterText.trim().toLowerCase();
  const [probes, setProbes] = useState(0);
  const passes = heldSinglePasses(plans, park.id, bookingDate);
  const passById = new Map(passes.map(pass => [pass.facilityId, pass]));
  const bookedById = new Map(
    passes.flatMap(pass => {
      const time = pass.start.time;
      if (!time) return [];
      return [
        [
          pass.facilityId,
          {
            experienceId: pass.facilityId,
            name: pass.name,
            returnTime: time,
          },
        ] as const,
      ];
    })
  );
  const selling = experiences.filter(
    (exp): exp is Experience => !!exp.individual
  );
  const rows = [
    ...selling.map(exp => ({
      id: exp.id,
      name: exp.name,
      price: exp.individual?.displayPrice,
      experience: exp,
      booked: bookedById.get(exp.id),
    })),
    ...[...bookedById.values()]
      .filter(item => !selling.some(exp => exp.id === item.experienceId))
      .map(item => ({
        id: item.experienceId,
        name: item.name,
        price: undefined as string | undefined,
        experience: undefined as Experience | undefined,
        booked: item,
      })),
  ]
    .filter(row => row.name.toLowerCase().includes(needle))
    .sort(
      (a, b) =>
        Number(!a.booked) - Number(!b.booked) || a.name.localeCompare(b.name)
    );
  const targetFor = (id: string) =>
    targetsHere.find(target => target.experienceId === id);

  return (
    <section className="mt-4" aria-label="Single Lightning Lane">
      <h3>Single Lightning Lane</h3>
      <p className="text-sm text-gray-700">
        Alert only. Autopilot cannot buy or change these. When one is for sale,
        or a return you already hold has an earlier time, it chimes and tells
        you to do it in the Disney app.{' '}
        <a
          className="underline"
          href={DISNEY_APP_URL}
          target="_blank"
          rel="noreferrer"
        >
          Open Disney
        </a>
      </p>
      {experiences.length === 0 && rows.length === 0 ? (
        <p className="mt-2 text-sm text-gray-600">
          The tipboard has not loaded yet.
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-2 text-sm text-gray-600">
          None of today&rsquo;s attractions are selling a Single Lightning Lane.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {rows.map(row => {
            const target = targetFor(row.id);
            const watching = !!target?.ill;
            return (
              <li
                key={row.id}
                className="rounded-sm border border-gray-200 p-2 text-sm"
              >
                {row.booked && (
                  <p className="text-xs font-semibold text-gray-700">
                    Booked — watch for a better time
                    {' · '}
                    <Time time={row.booked.returnTime} />
                  </p>
                )}
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 font-semibold">
                    {row.name}{' '}
                    {row.price && (
                      <span className="font-normal text-gray-500">
                        {row.price}
                      </span>
                    )}
                  </span>
                  {watching ? (
                    <Button type="small" onClick={() => stopIll(row.id)}>
                      Stop
                    </Button>
                  ) : (
                    <Button
                      type="small"
                      onClick={() => watchIll(row.id, row.name)}
                    >
                      {row.booked
                        ? 'Watch for a better time'
                        : 'Watch Single LL'}
                    </Button>
                  )}
                </div>
                {row.booked && passById.get(row.id) && (
                  <IllProbeButton
                    booking={passById.get(row.id)!}
                    nextAvailable={
                      row.experience?.individual?.nextAvailableTime
                    }
                    onDone={() => setProbes(count => count + 1)}
                  />
                )}
                {watching && target && (
                  <IllSetup
                    name={row.name}
                    target={target}
                    booked={!!row.booked}
                    onWindow={(which, value) =>
                      setTargetWindow(row.id, which, value)
                    }
                    onPrice={dollars => setIllMaxPrice(row.id, dollars)}
                    onImprovement={minutes =>
                      setIllImprovement(row.id, minutes)
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      <IllProbeLog refresh={probes} />
    </section>
  );
}

function IllSetup({
  name,
  target,
  booked,
  onWindow,
  onPrice,
  onImprovement,
}: {
  name: string;
  target: WatchTarget;
  booked: boolean;
  onWindow: (bound: 'after' | 'before', value: string) => void;
  onPrice: (dollars?: number) => void;
  onImprovement: (minutes?: number) => void;
}) {
  const alsoBooks = targetActs(target) || !!target.passkey;
  return (
    <div className="mt-2 space-y-2">
      <p className="text-xs text-gray-600">
        {booked ? 'Booked · watching for better' : 'Single LL · alert only'}
        {alsoBooks ? '. This ride is also armed for a Multi Pass.' : ''}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-gray-600">
          {booked
            ? 'Alert if the new return is between'
            : 'Alert if the return is between'}
        </span>
        <input
          type="time"
          aria-label={`Earliest return time for ${name}`}
          className="rounded-sm border border-gray-300 px-1 py-0.5"
          value={bound(target.after)}
          onChange={event => onWindow('after', event.target.value)}
        />
        <span className="text-gray-600">and</span>
        <input
          type="time"
          aria-label={`Latest return time for ${name}`}
          className="rounded-sm border border-gray-300 px-1 py-0.5"
          value={bound(target.before)}
          onChange={event => onWindow('before', event.target.value)}
        />
      </div>
      {booked ? (
        <label className="flex flex-wrap items-center gap-2 text-gray-600">
          Minutes earlier
          <input
            type="number"
            min={1}
            max={MAX_IMPROVEMENT_MINUTES}
            step="1"
            inputMode="numeric"
            aria-label={`Minimum improvement for ${name}`}
            className="w-16 rounded-sm border border-gray-300 px-1 py-0.5"
            value={target.minImprovementMinutes ?? ''}
            onChange={event => {
              const raw = event.target.value;
              if (raw === '') {
                onImprovement(undefined);
                return;
              }
              const minutes = Number(raw);
              if (Number.isFinite(minutes)) onImprovement(minutes);
            }}
          />
          <span className="text-xs">
            Blank uses {MIN_IMPROVEMENT_MINUTES}. {MAX_IMPROVEMENT_MINUTES} is
            the most it will require.
          </span>
        </label>
      ) : (
        <label className="flex flex-wrap items-center gap-2 text-gray-600">
          Max price
          <input
            type="number"
            min={0}
            step="1"
            inputMode="decimal"
            aria-label={`Max price for ${name}`}
            className="w-20 rounded-sm border border-gray-300 px-1 py-0.5"
            value={target.maxPrice ?? ''}
            onChange={event => {
              const raw = event.target.value;
              if (raw === '') {
                onPrice(undefined);
                return;
              }
              const dollars = Number(raw);
              if (Number.isFinite(dollars)) onPrice(dollars);
            }}
          />
          <span className="text-xs">Leave blank for any price.</span>
        </label>
      )}
    </div>
  );
}
