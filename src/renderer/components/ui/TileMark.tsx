import React from 'react';

/** Brand mark: a single Talavera-style tile — four petals around a center, cobalt on white. */
export function TileMark({ className = 'h-10 w-10' }: { className?: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="9" fill="#fff" stroke="currentColor" strokeWidth="2" />
      <g fill="currentColor">
        <ellipse cx="20" cy="11" rx="4" ry="6.5" />
        <ellipse cx="20" cy="29" rx="4" ry="6.5" />
        <ellipse cx="11" cy="20" rx="6.5" ry="4" />
        <ellipse cx="29" cy="20" rx="6.5" ry="4" />
      </g>
      <circle cx="20" cy="20" r="3.2" fill="#fff" />
      <g fill="currentColor" opacity="0.55">
        <circle cx="6.5" cy="6.5" r="2" />
        <circle cx="33.5" cy="6.5" r="2" />
        <circle cx="6.5" cy="33.5" r="2" />
        <circle cx="33.5" cy="33.5" r="2" />
      </g>
    </svg>
  );
}
