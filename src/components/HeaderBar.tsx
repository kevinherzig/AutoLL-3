import { Children, Fragment, isValidElement } from 'react';

import useScreenState from '@/hooks/useScreenState';
import BackIcon from '@/icons/BackIcon';

import Button from './Button';

export default function HeaderBar({
  title,
  buttons,
  subhead,
}: {
  title: React.ReactNode;
  buttons?: React.ReactNode;
  subhead?: React.ReactNode;
}) {
  const { isFirstScreen } = useScreenState();

  function changeButtonColors(node: React.ReactNode): React.ReactNode {
    if (!isValidElement(node) || typeof node.type === 'string') return node;
    const n = node as React.JSX.Element;
    return n.type === Fragment ? (
      Children.map(n.props.children, changeButtonColors)
    ) : (
      <n.type
        {...n.props}
        color="bg-white text-ink"
        className={`px-1.5! ${n.props.className ?? ''}`}
      />
    );
  }

  return (
    <div className="sticky top-0 z-20 bg-paper px-3 pt-2 pb-2 text-ink">
      <div className="flex min-h-11 flex-wrap items-center justify-end gap-x-1.5 gap-y-1">
        {!isFirstScreen && (
          <Button
            back
            border=""
            color="bg-transparent text-ink"
            className="-ml-2"
            title="Go Back"
          >
            <BackIcon />
          </Button>
        )}
        <h1 className="font-display flex-1 self-center overflow-hidden py-1 text-[26px] leading-tight font-bold tracking-[-0.02em] text-ellipsis whitespace-nowrap">
          {title}
        </h1>
        {changeButtonColors(buttons)}
      </div>
      <div className="flex flex-col gap-y-1.5 pt-1.5 text-sm font-bold text-accent empty:hidden">
        {subhead}
      </div>
    </div>
  );
}
