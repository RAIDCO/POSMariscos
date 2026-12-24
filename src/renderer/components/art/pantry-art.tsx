import React from 'react';
import { CORAL, Dots, GLAZE, LEAF, SEA, SHELL, SUN } from './glaze';

export const PANTRY_ART = {
  ceviche: (
    <>
      <path d="M11 33 C10 24 18 20 24 23 C27 15 38 15 41 22 C48 19 54 25 53 33 Z" fill={SHELL} />
      <path d="M40 23 C40 13 51 10 57 17 C57 25 50 30 44 28 Z" fill={LEAF} />
      <path d="M46 25 L52 15 M46 25 L56 20" strokeWidth="1.700" />
      <path d="M6 33 H58 C57 47 47 55 32 55 C17 55 7 47 6 33 Z" fill={GLAZE} />
      <path
        d="M12 42 C16 37 20 37 24 42 C28 47 32 47 36 42 C40 37 44 37 48 42 L52 42"
        stroke={SEA}
        strokeWidth="4"
      />
      <path d="M6 33 H58 C57 47 47 55 32 55 C17 55 7 47 6 33 Z" />
      <g stroke="none">
        <circle cx="21" cy="28" r="2.600" fill={CORAL} />
        <circle cx="35" cy="24" r="2.600" fill={CORAL} />
        <circle cx="28" cy="23" r="2.200" fill={LEAF} />
        <circle cx="42" cy="29" r="2.200" fill={LEAF} />
        <circle cx="30" cy="30" r="2.200" fill={SUN} />
      </g>
    </>
  ),
  cocktail: (
    <>
      <path d="M13 17 H49 C50 31 43 40 31 40 C19 40 12 31 13 17 Z" fill={GLAZE} />
      <path d="M15 24 H47.500 C46 34 40 40 31 40 C22 40 16 34 15 24 Z" fill={CORAL} />
      <path d="M13 17 H49 C50 31 43 40 31 40 C19 40 12 31 13 17 Z M31 40 V54 M20 56 C24 52 38 52 42 56 Z" />
      <path d="M18 23 C10 21 8 11 16 7 C22 5 27 9 25 14 L20 13 C18 13 18 16 21 18 Z" fill={CORAL} />
      <circle cx="49" cy="14" r="7.500" fill={LEAF} />
      <path d="M49 7 V21 M42 14 H56" strokeWidth="1.700" />
      <Dots
        at={[
          [25, 31],
          [33, 29],
          [37, 34],
        ]}
      />
    </>
  ),
  sauce: (
    <>
      <path d="M27 5 H37 V12 H27 Z" fill="#54656c" />
      <path
        d="M28 12 H36 C36 20 45 21 45 30 V54 C45 58 42 59 40 59 H24 C22 59 19 58 19 54 V30 C19 21 28 20 28 12 Z"
        fill="#e8826c"
      />
      <path d="M19 32 H45 V52 H19 Z" fill={GLAZE} />
      <path
        d="M22.500 42 C26 35.500 34 35.500 37.500 41 L42 37.500 V46.500 L37.500 43 C34 48.500 26 48.500 22.500 42 Z"
        fill={SEA}
        strokeWidth="1.900"
      />
      <Dots at="27.500,41" r={1.4} />
    </>
  ),
  tostadas: (
    <>
      <path d="M9 38 C9 46 18 51 32 51 C46 51 55 46 55 38" fill={SUN} />
      <path d="M9 31 C9 39 18 45 32 45 C46 45 55 39 55 31" fill={SUN} />
      <ellipse cx="32" cy="26" rx="24" ry="12" fill={SUN} />
      <path d="M9 38 V26 M55 38 V26" />
      <path
        d="M18 25 c2 -3 6 -3 7 0 M30 20 c2 -2 5 -2 6 0 M38 28 c2 -3 7 -3 8 0 M27 32 c2 -2 5 -2 6 0"
        strokeWidth="1.800"
      />
    </>
  ),
  lime: (
    <>
      <circle cx="32" cy="32" r="25" fill={LEAF} />
      <circle cx="32" cy="32" r="19" fill="#e6f2d3" />
      <path d="M32 13 V51 M13 32 H51 M18.600 18.600 L45.400 45.400 M45.400 18.600 L18.600 45.400" />
      <circle cx="32" cy="32" r="2.500" fill={GLAZE} />
    </>
  ),
  drink: (
    <>
      <path d="M20 14 H46 L42 57 H24 Z" fill={GLAZE} />
      <path d="M21.300 27 H44.700 L42 57 H24 Z" fill={SEA} />
      <path d="M20 14 H46 L42 57 H24 Z" />
      <path d="M33 27 L38 4 L45 6" />
      <path d="M27 33 h8 v8 h-8 Z M32 44 h7 v7 h-7 Z" fill={GLAZE} strokeWidth="1.800" />
    </>
  ),
  frozen: (
    <>
      <path d="M13 13 H51 L49 57 H15 Z" fill={SEA} />
      <path d="M11 7 H53 V14 H11 Z" fill={GLAZE} />
      <path
        d="M32 21 V49 M20 28 L44 42 M44 28 L20 42 M28 22 L32 26 L36 22 M28 48 L32 44 L36 48"
        stroke={GLAZE}
        strokeWidth="6"
      />
      <path d="M32 21 V49 M20 28 L44 42 M44 28 L20 42 M28 22 L32 26 L36 22 M28 48 L32 44 L36 48" />
    </>
  ),
  box: (
    <>
      <path d="M8 21 L32 10 L56 21 L32 32 Z" fill={SHELL} />
      <path d="M8 21 V44 L32 56 V32 Z" fill={SUN} />
      <path d="M56 21 V44 L32 56 V32 Z" fill={SHELL} />
      <path d="M20 15.500 L44 26.500 V35 M13 40 L19 43" />
    </>
  ),
} satisfies Record<string, React.ReactNode>;
