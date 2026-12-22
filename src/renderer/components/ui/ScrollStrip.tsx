import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** A row that scrolls sideways and says so: an arrow shows on each side where there is more. */
export function ScrollStrip({
  className = '',
  arrowClass,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & {
  /** Background behind the arrows, the same as what is under the row. */
  arrowClass: string;
}): React.JSX.Element {
  const row = useRef<HTMLDivElement | null>(null);
  const [more, setMore] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(measure); // what is inside may have changed
  useEffect(() => {
    if (!row.current) return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(row.current);
    return () => watcher.disconnect();
  }, [measure]);

  const move = (direction: 1 | -1) => {
    const el = row.current;
    el?.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: 'smooth' });
  };

  return (
    <div className="relative min-w-0 flex-1 self-end">
      <div ref={row} onScroll={measure} className={`scroll-strip flex ${className}`} {...rest}>
        {children}
      </div>
      {more.left && <Arrow side="left" className={arrowClass} onClick={() => move(-1)} />}
      {more.right && <Arrow side="right" className={arrowClass} onClick={() => move(1)} />}
    </div>
  );
}

function Arrow({
  side,
  className,
  onClick,
}: {
  side: 'left' | 'right';
  className: string;
  onClick: () => void;
}): React.JSX.Element {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={side === 'left' ? 'Ver lo anterior' : 'Ver más'}
      onClick={onClick}
      className={`absolute inset-y-0 flex w-[44px] items-center justify-center text-cobalt ${className} ${side === 'left' ? 'left-0' : 'right-0'}`}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-surface">
        <Icon className="h-5 w-5" />
      </span>
    </button>
  );
}
