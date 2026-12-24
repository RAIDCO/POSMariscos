import React, { useId } from 'react';

const FISH =
  'M58 31 C50 12.500 26 10.500 16.500 27.500 L6 19 C9 27 9 35.500 6 44 L16.500 35 C26 52 50 50 58 31 Z';
const SEA = 'M0 36 C7 30 14 29.500 22 34 S38 40 46 34 S58 29.500 64 33.500 V64 H0 Z';

/**
 * The shop's mark: a fish half in the water. The same drawing is in index.html (start-up screen)
 * and in build/icon.png (Windows).
 */
export function Logo({ className = 'h-11 w-11' }: { className?: string }): React.JSX.Element {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
      <clipPath id={`${id}-badge`}>
        <rect width="64" height="64" rx="15" />
      </clipPath>
      <clipPath id={`${id}-fish`}>
        <path d={FISH} />
      </clipPath>
      <g clipPath={`url(#${id}-badge)`}>
        <rect width="64" height="64" fill="#005859" />
        <path d={SEA} fill="#1b6f96" />
      </g>
      <path d={FISH} fill="#fff" />
      <path d={SEA} fill="#a5d3e2" clipPath={`url(#${id}-fish)`} />
      <circle cx="45.500" cy="25" r="3.100" fill="#06393d" />
    </svg>
  );
}
