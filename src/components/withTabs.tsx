import { use, useCallback, useMemo, useRef } from 'react';

import NavContext from '@/contexts/NavContext';
import TabsContext, { LeaveGuard, TabDef } from '@/contexts/TabContext';

export default function withTabs<N extends string>(
  { tabs, footer }: { tabs: TabDef<N>[]; footer: React.ReactNode },
  Component: React.FC<{ tab: TabDef<N> }>
) {
  return function Tabbed({ tabName }: { tabName: N }) {
    const { goTo } = use(NavContext);
    // A running NextLL search stops when its tab is left. A screen with work
    // to lose sets a guard, and the change waits on the person's answer.
    const leaveGuard = useRef<LeaveGuard>(undefined);
    const setLeaveGuard = useCallback((guard: LeaveGuard | undefined) => {
      leaveGuard.current = guard;
    }, []);
    const changeTab = useCallback(
      (name: N) => {
        if (name === tabName) return;
        const leave = () => goTo(<Tabbed tabName={name} />, { replace: true });
        if (leaveGuard.current?.(name, leave)) return;
        leave();
      },
      [tabName, goTo]
    );
    const positions = useRef(Object.fromEntries(tabs.map(t => [t.name, 0])));
    const active = tabs.find(({ name }) => name === tabName) ?? tabs[0];
    const activeName = active?.name ?? '';
    // A fresh object every render re-subscribed the scroll listener on every
    // poll, and the effect then jumped the scroller back to the saved offset.
    // After a long run that fought the tap which had just opened a screen.
    const scrollPos = useMemo(
      () => ({
        get: () => positions.current[activeName] ?? 0,
        set: (pos: number) => {
          positions.current[activeName] = pos;
        },
      }),
      [activeName]
    );

    if (!active) return null;

    return (
      <TabsContext
        value={{
          tabs,
          active,
          changeTab: changeTab as (tab: string) => void,
          setLeaveGuard,
          scrollPos,
          footer,
        }}
      >
        <Component tab={active} />
      </TabsContext>
    );
  };
}
