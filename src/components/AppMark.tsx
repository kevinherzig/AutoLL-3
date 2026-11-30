import { APP_NAME } from '@/appIdentity';

/**
 * The fork's name, with the K set apart so a glance tells it from upstream.
 *
 * Upstream's menu ends "AutoLL-3 · rev". This one ends the same way, and the
 * K is a mark rather than another letter in the word.
 */
export default function AppMark() {
  const marked = APP_NAME.endsWith('K');
  const stem = marked ? APP_NAME.slice(0, -1) : APP_NAME;
  return (
    <span>
      {stem}
      {marked && (
        <span className="ml-0.5 inline-block rounded-sm bg-amber-400 px-1 align-baseline text-[0.75em] font-black leading-none text-black">
          K
        </span>
      )}
    </span>
  );
}
