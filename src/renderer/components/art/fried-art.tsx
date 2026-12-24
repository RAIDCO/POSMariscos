import React from 'react';
import { BROWN, CORAL, Dots, GLAZE, GOLD, LEAF, RED, SEA, SHELL, SUN } from './glaze';
import { BOWL, onionRings } from './sea-art';

const blob = (x: number, y: number, fill: string) => (
  <path
    transform={`translate(${x} ${y})`}
    d="M2 12 C0 5 7 0 14 1 C22 0 28 5 26 13 C28 20 21 25 14 23 C6 25 0 19 2 12 Z"
    fill={fill}
  />
);

const cube = (x: number, y: number, top: string, side: string) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 6 L13 0 L26 6 L13 12 Z" fill={top} />
    <path d="M0 6 V20 L13 27 V12 Z" fill={side} />
    <path d="M26 6 V20 L13 27 V12 Z" fill={top} />
  </g>
);

const fry = (x: number, y: number, h: number, turn: number) => (
  <rect
    x={x}
    y={y}
    width="6.500"
    height={h}
    rx="1.500"
    transform={`rotate(${turn} ${x + 3} ${y + h})`}
    fill={SUN}
  />
);

const wedge = (transform: string) => (
  <g transform={transform}>
    <path d="M2 14 C12 -2 38 -2 48 14 C38 24 12 24 2 14 Z" fill={SUN} />
    <path d="M2 14 C12 24 38 24 48 14 C40 32 10 32 2 14 Z" fill={BROWN} />
  </g>
);

export const FRIED_ART = {
  soup: (
    <>
      <path d="M22 5 C18 10 26 13 22 19 M33 3 C29 8 37 12 33 18 M44 5 C40 10 48 13 44 19" />
      <path d="M6 31 C8 23 56 23 58 31 Z" fill={RED} />
      <path d="M30 30 C28 24 35 20 41 23 M18 28 h6" stroke={GLAZE} strokeWidth="3" />
      <path d={BOWL} fill={GLAZE} />
      <path
        d="M9 42 L16 38 L23 44 L30 38 L37 44 L44 38 L51 44 L55 41"
        stroke={SEA}
        strokeWidth="3"
      />
      <path d={BOWL} />
    </>
  ),
  'breaded-shrimp': (
    <>
      <path d="M15 43 L5 48 L11 52 L10 59 L25 48 Z" fill={CORAL} />
      <path
        d="M14 42 C9 32 16 17 30 11 C42 6 56 9 58 18 C60 28 50 31 42 32 C34 33 28 39 26 49 C21 50 16 47 14 42 Z"
        fill={GOLD}
      />
      <Dots at="22,34 27,24 20,40 35,18 33,27 44,14 43,24 52,19 26,31 38,12" />
    </>
  ),
  'breaded-fish': (
    <>
      <path
        d="M6 38 C7 20 30 10 48 13 C59 15 60 26 53 33 C45 42 28 51 15 50 C9 49 6 44 6 38 Z"
        fill={GOLD}
      />
      <Dots at="15,35 22,27 19,43 30,20 31,33 40,18 41,28 50,21 28,42 38,38 48,31" />
      <path d="M36 47 C40 38 54 36 60 44 C58 54 46 60 38 55 C36 53 35 50 36 47 Z" fill={LEAF} />
      <path d="M41 50 C46 44 52 43 56 46" strokeWidth="1.800" />
    </>
  ),
  nuggets: (
    <>
      {blob(19, 5, GOLD)}
      {blob(4, 31, GOLD)}
      {blob(33, 32, GOLD)}
      <Dots at="28,13 36,11 33,20 41,17 12,40 20,38 17,48 25,45 42,41 50,40 46,49 54,48" />
    </>
  ),
  boneless: (
    <>
      <path d="M22 9 C20 4 26 2 28 6" stroke={LEAF} strokeWidth="3.500" />
      {blob(18, 7, RED)}
      {blob(6, 21, RED)}
      {blob(31, 20, RED)}
      <path
        d="M26 13 C29 11 33 11 36 13 M14 28 C16 26 20 26 22 27 M39 27 C42 25 46 25 48 27"
        stroke={GLAZE}
        strokeWidth="2.400"
      />
      <path d="M5 38 H59 L54 56 H10 Z" fill={GLAZE} />
      <path d="M8 47 H56" stroke={SUN} strokeWidth="4.500" />
      <path d="M5 38 H59 L54 56 H10 Z" />
    </>
  ),
  'popcorn-chicken': (
    <>
      {[
        [15, 21, 7],
        [27, 13, 8],
        [40, 15, 7.5],
        [49, 23, 6.5],
        [33, 23, 7.5],
        [22, 26, 6],
        [43, 27, 6],
      ].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill={GOLD} />
      ))}
      <path d="M10 28 H54 L49 59 H15 Z" fill={GLAZE} />
      <path d="M19 28 H28 L28.500 59 H22 Z M36 28 H45 L42 59 H35.500 Z" fill={RED} stroke="none" />
      <path d="M10 28 H54 L49 59 H15 Z" />
    </>
  ),
  drumstick: (
    <>
      <path
        d="M36 38 L46 48 C44 53 48 57 52 55 C53 58 58 58 58 54 C62 52 60 47 56 47 C56 43 52 41 48 44 L40 34 Z"
        fill={GLAZE}
      />
      <path
        d="M9 13 C18 2 38 5 44 18 C49 29 44 40 35 42 C23 45 9 39 6 28 C4 22 6 17 9 13 Z"
        fill={GOLD}
      />
      <path d="M13 19 C17 12 25 11 31 14" stroke={GLAZE} strokeWidth="2.600" />
      <Dots at="16,28 23,24 25,34 33,27 36,35" />
    </>
  ),
  'chicken-cubes': (
    <>
      {cube(19, 4, '#fbe3c8', '#f0c69c')}
      {cube(5, 28, '#fbe3c8', '#f0c69c')}
      {cube(33, 28, '#fbe3c8', '#f0c69c')}
    </>
  ),
  tenders: (
    <>
      <path
        d="M8 23 C6 14 14 7 21 11 L52 26 C60 30 58 41 49 40 L16 33 C11 32 9 28 8 23 Z"
        fill={GOLD}
      />
      <path
        d="M5 47 C4 39 12 34 19 38 L46 46 C55 49 53 60 44 59 L14 56 C8 55 5 52 5 47 Z"
        fill={GOLD}
      />
      <Dots at="17,20 26,20 24,29 36,25 35,34 46,31 14,46 24,45 22,52 34,49 43,53" />
    </>
  ),
  burger: (
    <>
      <path d="M8 27 C8 13 19 7 32 7 C45 7 56 13 56 27 Z" fill={GOLD} />
      <path
        d="M7 32 C11 27 15 35 20 31 S28 35 33 31 S42 35 47 31 S55 34 57 31 V37 H7 Z"
        fill={LEAF}
      />
      <rect x="7" y="37" width="50" height="9" rx="4.500" fill={BROWN} />
      <path d="M9 46 H55 V50 C55 54 52 57 48 57 H16 C12 57 9 54 9 50 Z" fill={GOLD} />
      <path d="M22 16 l3 -2 M33 13 h3.500 M42 18 l3 2 M29 20 h3.500" />
    </>
  ),
  'cheese-sticks': (
    <>
      <g transform="rotate(-24 32 32)">
        <path d="M22 17 C30 23 38 23 46 17 V33 C38 28 30 28 22 33 Z" fill="#fff3c4" />
        <rect x="1" y="16" width="24" height="18" rx="7" fill={GOLD} />
        <rect x="43" y="16" width="20" height="18" rx="7" fill={GOLD} />
        <rect x="6" y="42" width="52" height="17" rx="7" fill={GOLD} />
        <Dots at="7,24 14,28 18,21 50,22 57,27 15,48 24,53 33,48 42,53 50,48" />
      </g>
    </>
  ),
  'onion-rings': onionRings,
  fries: (
    <>
      {fry(14, 12, 26, -9)}
      {fry(21, 7, 30, -4)}
      {fry(28.5, 4, 32, 0)}
      {fry(36, 8, 28, 4)}
      {fry(43, 13, 24, 9)}
      <path d="M10 30 C18 37 46 37 54 30 L49 59 H15 Z" fill={RED} />
      <circle cx="32" cy="47" r="5.500" fill={GLAZE} />
    </>
  ),
  'potato-wedge': (
    <>
      {wedge('translate(12 5) rotate(-14 25 14)')}
      {wedge('translate(4 30) rotate(8 25 14)')}
    </>
  ),
  'waffle-fries': (
    <>
      <circle cx="32" cy="32" r="25" fill={GOLD} />
      <path
        d="M20 20 h7 v7 h-7 Z M37 20 h7 v7 h-7 Z M20 37 h7 v7 h-7 Z M37 37 h7 v7 h-7 Z M29.500 9.500 h5 v5 h-5 Z M29.500 49.500 h5 v5 h-5 Z M9.500 29.500 h5 v5 h-5 Z M49.500 29.500 h5 v5 h-5 Z M29 29 h6 v6 h-6 Z"
        fill={SHELL}
        strokeWidth="1.900"
      />
    </>
  ),
  ice: (
    <>
      {cube(19, 4, GLAZE, SEA)}
      {cube(5, 28, GLAZE, SEA)}
      {cube(33, 28, GLAZE, SEA)}
    </>
  ),
} satisfies Record<string, React.ReactNode>;
