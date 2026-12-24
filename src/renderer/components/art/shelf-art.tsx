import React from 'react';
import { CORAL, DARK, Dots, GLAZE, GOLD, GREEN, LEAF, RED, SEA, SUN } from './glaze';
import { BOWL } from './sea-art';

const NOODLES =
  'M13 30 C13 20 21 20 21 30 M21 30 C21 18 30 18 30 30 M30 30 C30 18 40 18 40 30 M40 30 C40 20 50 20 50 30';

const maki = (x: number, y: number, inside: string) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 10 V24 C0 32 30 32 30 24 V10" fill={DARK} />
    <ellipse cx="15" cy="10" rx="15" ry="9" fill={GLAZE} />
    <ellipse cx="15" cy="10" rx="6.500" ry="4" fill={inside} strokeWidth="1.800" />
  </g>
);

export const SHELF_ART = {
  'soda-can': (
    <>
      <path d="M20 6 H44 L48 14 V51 L44 58 H20 L16 51 V14 Z" fill={SEA} />
      <path d="M16 14 H48 M16 51 H48" />
      <path d="M16 24 C26 18 38 32 48 25 V41 C38 48 26 34 16 41 Z" fill={GLAZE} />
      <circle cx="32" cy="33" r="4.500" fill={CORAL} />
      <path d="M28 6 C28 3 36 3 36 6" />
    </>
  ),
  juice: (
    <>
      <path d="M24 4 H40 V13 H24 Z" fill={GREEN} />
      <path
        d="M25 13 H39 C39 19 49 20 49 29 V54 C49 58 47 60 43 60 H21 C17 60 15 58 15 54 V29 C15 20 25 19 25 13 Z"
        fill={RED}
      />
      <path d="M15 31 H49 V51 H15 Z" fill={GLAZE} />
      <circle cx="32" cy="42" r="6" fill={RED} />
      <path d="M32 36 l-3 -2 M32 36 l3 -2" stroke={GREEN} strokeWidth="2.600" />
    </>
  ),
  water: (
    <>
      <path d="M26 3 H38 V10 H26 Z" fill="#4e8fb4" />
      <path
        d="M27 10 H37 C37 17 45 18 45 26 V31 L43 35 L45 39 V55 C45 58 43 60 40 60 H24 C21 60 19 58 19 55 V39 L21 35 L19 31 V26 C19 18 27 17 27 10 Z"
        fill="#dceef5"
      />
      <path
        d="M32 40 C35 44 37 46 37 49 C37 52 35 54 32 54 C29 54 27 52 27 49 C27 46 29 44 32 40 Z"
        fill={SEA}
      />
      <path d="M21 35 H43" />
    </>
  ),
  beer: (
    <>
      <path d="M27 3 H37 V8 H27 Z" fill={SUN} />
      <path
        d="M28 8 H36 V20 C36 25 44 26 44 34 V55 C44 58 42 60 39 60 H25 C22 60 20 58 20 55 V34 C20 26 28 25 28 20 Z"
        fill="#a8693c"
      />
      <path d="M20 37 H44 V53 H20 Z" fill={SUN} />
      <path
        d="M32 40 l1.600 3.200 l3.600 .4 l-2.700 2.400 l.8 3.500 l-3.300 -1.800 l-3.300 1.800 l.8 -3.500 l-2.700 -2.400 l3.600 -.4 Z"
        fill={GLAZE}
        strokeWidth="1.500"
      />
    </>
  ),
  'tostadas-bag': (
    <>
      <path d="M12 9 H52 L55 57 H9 Z" fill="#eef6f8" />
      <path d="M17 26 C17 19 47 19 47 26 V44 C47 52 17 52 17 44 Z" fill={GOLD} />
      <ellipse cx="32" cy="27" rx="15" ry="6.500" fill={SUN} />
      <path d="M17 33 C17 41 47 41 47 33 M17 39 C17 47 47 47 47 39" />
      <path d="M12 9 H52 V16 H11.500 Z" fill={RED} />
      <Dots at="26,26 33,28 38,25" />
    </>
  ),
  crackers: (
    <>
      <g transform="rotate(9 38 24)">
        <rect x="22" y="7" width="33" height="33" rx="4" fill={GOLD} />
      </g>
      <rect x="8" y="22" width="34" height="34" rx="4" fill="#fbe0a6" />
      <Dots at="17,31 25,31 33,31 17,39 25,39 33,39 17,47 25,47 33,47" r={1.8} />
    </>
  ),
  'ramen-pack': (
    <>
      <path
        d="M10 8 L14 11 L18 8 L22 11 L26 8 L30 11 L34 8 L38 11 L42 8 L46 11 L50 8 L54 11 V53 L50 56 L46 53 L42 56 L38 53 L34 56 L30 53 L26 56 L22 53 L18 56 L14 53 L10 56 Z"
        fill={RED}
      />
      <circle cx="32" cy="32" r="14" fill={GLAZE} />
      <path d="M22 31 H42 C42 38 38 41 32 41 C26 41 22 38 22 31 Z" fill={SUN} />
      <path
        d="M25 30 C25 25 29 25 29 30 M31 30 C31 25 35 25 35 30 M37 28 L41 21"
        strokeWidth="1.900"
      />
    </>
  ),
  'ramen-cup': (
    <>
      <path d="M50 4 L41 24 M45 4 L36 24" />
      <path d="M14 25 C14 15 22 15 23 24 C24 13 33 13 34 24 C35 14 45 14 46 25 Z" fill={SUN} />
      <path d="M10 25 H54 L48 59 H16 Z" fill={GLAZE} />
      <path d="M12 34 H52 L49.500 49 H14.500 Z" fill={RED} />
      <path d="M22 43 C25 38 28 46 32 42 S38 39 42 42" stroke={GLAZE} strokeWidth="2.800" />
      <path d="M10 25 H54 L48 59 H16 Z" />
    </>
  ),
  'ramen-bowl': (
    <>
      <path d="M58 6 L33 30 M52 3 L28 30" />
      <path d={`${NOODLES} V33 H13 Z`} fill={SUN} />
      <path d={BOWL} fill={RED} />
      <path d="M9 41 H55" stroke={GLAZE} strokeWidth="3.600" />
      <path d={BOWL} />
      <path d="M24 55 L22 60 H42 L40 55" fill={RED} />
    </>
  ),
  'rice-noodles': (
    <>
      <path d="M13 6 C19 22 19 42 13 58 H51 C45 42 45 22 51 6 Z" fill="#fdf8ef" />
      <path
        d="M20 6 C25 22 25 42 20 58 M27 6 C29 22 29 42 27 58 M37 6 C35 22 35 42 37 58 M44 6 C39 22 39 42 44 58"
        strokeWidth="1.700"
      />
      <path d="M17 26 H47 V38 H17 Z" fill={SEA} />
    </>
  ),
  'fortune-cookie': (
    <>
      <path d="M36 32 L59 40 L56 49 L33 41 Z" fill={GLAZE} />
      <path d="M41 38 L52 42" />
      <path
        d="M5 38 C3 20 18 8 34 11 C49 14 56 27 51 41 C47 48 41 43 38 38 C34 32 27 32 24 39 C21 47 8 50 5 38 Z"
        fill={GOLD}
      />
      <path d="M34 11 C27 16 24 26 24 39 M16 22 C14 26 13 30 14 34" />
    </>
  ),
  chopsticks: (
    <>
      <path d="M21 4 L27 60 M33 4 L31 60" strokeWidth="5.500" />
      <path d="M21 4 L27 60 M33 4 L31 60" stroke={GOLD} strokeWidth="2" />
      <path d="M15 28 H41 L38 60 H20 Z" fill={RED} />
      <path d="M29 38 V52 M24 42 H34 M25 47 H33" stroke={GLAZE} strokeWidth="2.400" />
    </>
  ),
  sushi: (
    <>
      {maki(28, 4, CORAL)}
      {maki(5, 27, LEAF)}
    </>
  ),
  bag: (
    <>
      <path d="M22 22 V12 C22 3 42 3 42 12 V22" />
      <path d="M11 20 H53 L56 57 H8 Z" fill={SEA} />
      <path d="M22 28 V22 M42 28 V22 M23 41 L30 48 L42 35" />
    </>
  ),
} satisfies Record<string, React.ReactNode>;
