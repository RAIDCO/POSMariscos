import React from 'react';
import { ScrollStrip } from '../ui/ScrollStrip';

export interface SectionTab<T extends string> {
  id: T;
  label: string;
  /** Quiet figure next to the name, for example how many products there are. */
  count?: number | undefined;
}

/** Top of every section except Vender: what you can look at on the left, what you can do on the right. */
export function SectionBar<T extends string>({
  tabs,
  active,
  onSelect,
  children,
}: {
  tabs: SectionTab<T>[];
  active: string;
  onSelect: (id: T) => void;
  children?: React.ReactNode | undefined;
}): React.JSX.Element {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-3 pt-2 sm:px-6 lg:min-h-16 lg:flex-nowrap lg:pt-0">
      <ScrollStrip role="tablist" arrowClass="bg-surface" className="gap-1">
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelect(tab.id)}
              className={`shrink-0 border-b-[3px] px-3 pt-2.5 pb-3 text-[15px] font-bold whitespace-nowrap transition-colors ${
                isActive
                  ? 'border-cobalt text-ink'
                  : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span className="ml-1.5 font-normal text-ink-faint tabular-nums">{tab.count}</span>
              )}
            </button>
          );
        })}
      </ScrollStrip>
      {children && (
        <div className="flex w-full flex-wrap items-center gap-2 pb-2 lg:w-auto lg:shrink-0 lg:pb-0">
          {children}
        </div>
      )}
    </header>
  );
}
