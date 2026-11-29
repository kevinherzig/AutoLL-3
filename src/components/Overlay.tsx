import { useEffect, useState } from 'react';

interface Props extends React.HTMLProps<HTMLDivElement> {
  color?: string;
}

/** How many sheets are holding the document still. */
let scrollLocks = 0;

/** Stop the page moving under a sheet. The stylesheet scroll returns at zero. */
function lockBodyScroll(): () => void {
  scrollLocks += 1;
  document.body.style.overflow = 'hidden';
  return () => {
    scrollLocks = Math.max(0, scrollLocks - 1);
    if (scrollLocks === 0) document.body.style.overflow = '';
  };
}

export default function Overlay(props: Props) {
  const {
    children,
    color = 'bg-black/75',
    className = '',
    onClick,
    ...attrs
  } = props;
  // The tap that opened this sheet is still in flight on iOS, and the new
  // backdrop is what sits under the finger once React paints. Ignore clicks
  // until the next turn so that tap cannot also dismiss the sheet.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setArmed(true), 0);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => lockBodyScroll(), []);
  return (
    <div
      className={`fixed inset-0 z-40 flex items-center justify-center p-2 ${color} ${className}`}
      {...attrs}
      onClick={event => {
        if (!armed) {
          event.stopPropagation();
          return;
        }
        onClick?.(event);
      }}
    >
      {children}
    </div>
  );
}
