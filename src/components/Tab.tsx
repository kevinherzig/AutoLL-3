import { use, useLayoutEffect } from 'react';

import TabsContext from '@/contexts/TabContext';
import useScreenState from '@/hooks/useScreenState';

import Screen, { ScreenProps } from './Screen';
import TabButton from './TabButton';
import AutopilotStatusRow from './ll/AutopilotStatusRow';
import RebookingStrip from './ll/RebookingStrip';

export default function Tab({
  title,
  buttons,
  subhead,
  bottomRow,
  children,
  ref,
}: ScreenProps & {
  /**
   * A tab's own row at the top of the footer, within reach of a thumb, where
   * the header is not.
   */
  bottomRow?: React.ReactNode;
}) {
  const { tabs, scrollPos, footer } = use(TabsContext);
  const { isActiveScreen } = useScreenState();

  // The document scrolls, so each tab keeps its own window offset. A hidden
  // screen must not listen: it would record the screen on top as its own.
  useLayoutEffect(() => {
    if (!isActiveScreen) return;
    window.scrollTo(0, scrollPos.get());
    const updateScrollPos = () => scrollPos.set(window.scrollY);
    window.addEventListener('scroll', updateScrollPos, { passive: true });
    return () => {
      scrollPos.set(window.scrollY);
      window.removeEventListener('scroll', updateScrollPos);
    };
  }, [scrollPos, isActiveScreen]);

  return (
    <Screen
      title={title}
      buttons={buttons}
      subhead={subhead}
      footer={
        <>
          {bottomRow}
          {/* Above the tabs, never below them. Below, it appeared only while
              Autopilot ran and only off Today, so the tabs rode 28 px higher
              on every other tab and a thumb aimed at them met this row --
              which on NextLL ended the search. */}
          <RebookingStrip />
          <AutopilotStatusRow />
          {/* The gear is the row's last item rather than laid over its end,
              where it covered part of NextLL. Five tabs and the gear fit a
              360 px phone. */}
          <div className="relative flex items-center justify-center">
            {tabs.map(tab => (
              <TabButton {...tab} key={tab.name} />
            ))}
            {footer}
          </div>
        </>
      }
      ref={ref}
    >
      {children}
    </Screen>
  );
}
