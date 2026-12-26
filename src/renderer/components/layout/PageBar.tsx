import React from 'react';

/** Top of every section except Vender: its name on the left, what can be done on the right. */
export function PageBar({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode | undefined;
}): React.JSX.Element {
  return (
    <header className="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-surface px-3 py-2 sm:px-6">
      <h1 className="text-xl font-extrabold text-ink">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
