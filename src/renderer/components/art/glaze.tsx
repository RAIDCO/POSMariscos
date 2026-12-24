import React from 'react';

export const CORAL = '#f4a48f';
export const SEA = '#a9d3e0';
export const SUN = '#f5ca5c';
export const LEAF = '#aacd80';
export const SHELL = '#efe3d1';
export const GLAZE = '#ffffff';
export const RED = '#e8745f';
export const ORANGE = '#f2a252';
export const GOLD = '#efb95a';
export const BROWN = '#b98560';
export const DARK = '#54656c';
export const GREEN = '#7fb069';
export const PINK = '#f8d3c8';

/** Points as pairs, or written like in an SVG: "21,21 30,40". */
export const Dots = ({ at, r = 1.3 }: { at: [number, number][] | string; r?: number }) => {
  const points = typeof at === 'string' ? at.split(' ').map((p) => p.split(',').map(Number)) : at;
  return (
    <g fill="currentColor" stroke="none">
      {points.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={r} />
      ))}
    </g>
  );
};

/** The same drawing smaller, with a line as thick as the others. */
export const Small = ({
  x,
  y,
  size,
  turn = 0,
  children,
}: {
  x: number;
  y: number;
  size: number;
  turn?: number;
  children: React.ReactNode;
}) => (
  <g
    transform={`translate(${x} ${y}) scale(${size}) rotate(${turn} 32 32)`}
    strokeWidth={Math.min(4.2, 2.1 / size)}
  >
    {children}
  </g>
);
