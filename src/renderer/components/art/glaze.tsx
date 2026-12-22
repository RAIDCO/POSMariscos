import React from 'react';

export const CORAL = '#f4a48f';
export const SEA = '#bcd0f2';
export const SUN = '#f5ca5c';
export const LEAF = '#aacd80';
export const SHELL = '#efe3d1';
export const GLAZE = '#ffffff';

export const Dots = ({ at, r = 1.3 }: { at: [number, number][]; r?: number }) => (
  <g fill="currentColor" stroke="none">
    {at.map(([x, y]) => (
      <circle key={`${x},${y}`} cx={x} cy={y} r={r} />
    ))}
  </g>
);
