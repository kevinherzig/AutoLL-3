import { use, useCallback, useMemo, useRef } from 'react';

import NavContext from '@/contexts/NavContext';
import TabsContext, { TabDef } from '@/contexts/TabContext';

export default function withTabs<N extends string>(
  { tabs, footer }: { tabs: TabDef<N>[]; footer: React.ReactNode },
  Component: React.FC<{ tab: TabDef<N> }>
) {
  return function Tabbed({ tabName }: { tabName: N }) {
    const { goTo } = use(NavContext);
    const changeTab = useCallback(
      (name: N) => {
        if (name !== tabName) {
          goTo(<Tabbed tabName={name} />, { replace: true });
        }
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
          scrollPos,
          footer,
        }}
      >
        <Component tab={active} />
      </TabsContext>
    );
  };
}
