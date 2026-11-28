import { use } from 'react';

import { Experience } from '@/api/ll';
import { DISNEY_APP_URL } from '@/autopilot/ill';
import { WatchTarget, targetActs } from '@/autopilot/watchlist';
import Button from '@/components/Button';
import AutopilotContext from '@/contexts/AutopilotContext';
import ExperiencesContext from '@/contexts/ExperiencesContext';
import { ParkTime } from '@/datetime';

const bound = (time?: ParkTime) => (time ? String(time).slice(0, 5) : '');

/**
 * Watches for paid Single Lightning Lanes.
 *
 * Alert only. The chips that book a Multi Pass are not offered here, and
 * nothing in this screen can buy, hold, or check out an Individual Lightning
 * Lane.
 */
export default function IllWatch({ filterText }: { filterText: string }) {
  const { experiences } = use(ExperiencesContext);
  const { targetsHere, watchIll, stopIll, setIllMaxPrice, setTargetWindow } =
    use(AutopilotContext);
  const needle = filterText.trim().toLowerCase();
  const selling = experiences
    .filter((exp): exp is Experience => !!exp.individual)
    .filter(exp => exp.name.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name));
  const targetFor = (id: string) =>
    targetsHere.find(target => target.experienceId === id);

  return (
    <section className="mt-4" aria-label="Single Lightning Lane">
      <h3>Single Lightning Lane</h3>
      <p className="text-sm text-gray-700">
        Alert only. Autopilot cannot buy these. When one is available it chimes
        and tells you to buy it in the Disney app.{' '}
        <a
          className="underline"
          href={DISNEY_APP_URL}
          target="_blank"
          rel="noreferrer"
        >
          Open Disney
        </a>
      </p>
      {experiences.length === 0 ? (
        <p className="mt-2 text-sm text-gray-600">
          The tipboard has not loaded yet.
        </p>
      ) : selling.length === 0 ? (
        <p className="mt-2 text-sm text-gray-600">
          None of today&rsquo;s attractions are selling a Single Lightning Lane.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {selling.map(exp => {
            const target = targetFor(exp.id);
            const watching = !!target?.ill;
            return (
              <li
                key={exp.id}
                className="rounded-sm border border-gray-200 p-2 text-sm"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 font-semibold">
                    {exp.name}{' '}
                    <span className="font-normal text-gray-500">
                      {exp.individual?.displayPrice}
                    </span>
                  </span>
                  {watching ? (
                    <Button type="small" onClick={() => stopIll(exp.id)}>
                      Stop
                    </Button>
                  ) : (
                    <Button
                      type="small"
                      onClick={() => watchIll(exp.id, exp.name)}
                    >
                      Watch Single LL
                    </Button>
                  )}
                </div>
                {watching && target && (
                  <IllSetup
                    experience={exp}
                    target={target}
                    onWindow={(which, value) =>
                      setTargetWindow(exp.id, which, value)
                    }
                    onPrice={dollars => setIllMaxPrice(exp.id, dollars)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function IllSetup({
  experience,
  target,
  onWindow,
  onPrice,
}: {
  experience: Experience;
  target: WatchTarget;
  onWindow: (bound: 'after' | 'before', value: string) => void;
  onPrice: (dollars?: number) => void;
}) {
  const alsoBooks = targetActs(target) || !!target.passkey;
  return (
    <div className="mt-2 space-y-2">
      <p className="text-xs text-gray-600">
        Single LL · alert only
        {alsoBooks ? '. This ride is also armed for a Multi Pass.' : ''}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-gray-600">Alert if the return is between</span>
        <input
          type="time"
          aria-label={`Earliest return time for ${experience.name}`}
          className="rounded-sm border border-gray-300 px-1 py-0.5"
          value={bound(target.after)}
          onChange={event => onWindow('after', event.target.value)}
        />
        <span className="text-gray-600">and</span>
        <input
          type="time"
          aria-label={`Latest return time for ${experience.name}`}
          className="rounded-sm border border-gray-300 px-1 py-0.5"
          value={bound(target.before)}
          onChange={event => onWindow('before', event.target.value)}
        />
      </div>
      <label className="flex flex-wrap items-center gap-2 text-gray-600">
        Max price
        <input
          type="number"
          min={0}
          step="1"
          inputMode="decimal"
          aria-label={`Max price for ${experience.name}`}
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
    </div>
  );
}
