import { use } from 'react';

import ThemeContext, { Theme } from '@/contexts/ThemeContext';

import HeaderBar from './HeaderBar';

export interface ScreenProps {
  title: React.ReactNode;
  children: React.ReactNode;
  buttons?: React.ReactNode;
  subhead?: React.ReactNode;
  footer?: React.ReactNode;
  theme?: Theme;
  ref?: React.RefObject<HTMLDivElement | null>;
}

export interface ScreenRef {
  scroll: (x: number, y: number) => void;
}

export default function Screen({
  title,
  buttons,
  subhead,
  footer,
  theme,
  children,
  ref,
}: ScreenProps) {
  theme ??= use(ThemeContext);

  return (
    <ThemeContext value={theme}>
      <div className="min-h-dvh">
        <HeaderBar title={title} buttons={buttons} subhead={subhead} />
        <div
          ref={ref}
          className={`relative px-3 ${
            footer ? 'pb-[calc(6.5rem+env(safe-area-inset-bottom))]' : 'pb-5'
          }`}
        >
          {children}
        </div>
        {footer && (
          <div
            className={`fixed inset-x-0 bottom-0 z-30 ${theme.bg} pb-[env(safe-area-inset-bottom)] text-white font-semibold`}
          >
            {footer}
          </div>
        )}
      </div>
    </ThemeContext>
  );
}
