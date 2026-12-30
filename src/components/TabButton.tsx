import { use } from 'react';

import TabsContext, { TabDef } from '@/contexts/TabContext';

export default function TabButton<N extends string>({ name, icon }: TabDef<N>) {
  const { active, changeTab } = use(TabsContext);
  if (!changeTab) return null;
  const isActive = active?.name === name;
  return (
    <button
      className={`px-1 pt-1.5 pb-2 ${isActive ? 'font-bold text-accent' : 'font-semibold text-gray-600'}`}
      aria-current={isActive ? 'page' : undefined}
      onClick={() => changeTab(name)}
    >
      <div
        className={`flex min-w-12 justify-center rounded-full py-1 ${isActive ? 'bg-accent/12' : ''}`}
      >
        {icon}
      </div>
      <div className="mt-1 text-xs">{name}</div>
    </button>
  );
}
