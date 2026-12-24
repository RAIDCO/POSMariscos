import React from 'react';
import { BROWN, DARK, Dots, GLAZE, GOLD, GREEN, LEAF, ORANGE, RED, SHELL, SUN } from './glaze';

const shaker = (body: string, lid: string, mark: React.ReactNode) => (
  <>
    <path d="M20 17 V11 C20 7 23 5 26 5 H38 C41 5 44 7 44 11 V17 Z" fill={lid} />
    <path d="M18 17 H46 V54 C46 57 44 59 41 59 H23 C20 59 18 57 18 54 Z" fill={body} />
    <path d="M18 28 H46 V49 H18 Z" fill={GLAZE} />
    <Dots at="27,11 32,11 37,11" />
    {mark}
  </>
);

const corn = (x: number, y: number, r = 4.6) => (
  <circle key={`${x},${y}`} cx={x} cy={y} r={r} fill={DARK} />
);

const cloveNail = (transform: string) => (
  <g transform={transform}>
    <path d="M-3 0 L-1.500 26 C-1 29 1 29 1.500 26 L3 0 Z" fill={BROWN} />
    <path
      d="M-3 0 C-9 -2 -10 -8 -9 -11 L-3 -6 L0 -12 L3 -6 L9 -11 C10 -8 9 -2 3 0 Z"
      fill={BROWN}
    />
    <circle cx="0" cy="-10" r="4.500" fill={GOLD} />
  </g>
);

export const SPICE_ART = {
  shaker: shaker(
    GREEN,
    DARK,
    <path d="M25 42 C25 34 32 32 39 33 C39 40 33 45 25 42 Z M25 42 L33 37" fill={LEAF} />,
  ),
  'shaker-red': shaker(
    RED,
    RED,
    <>
      <path d="M25 42 C32 45 38 41 39 34 C33 34 25 36 25 42 Z" fill={RED} />
      <path d="M39 34 L41 32" />
    </>,
  ),
  grinder: (
    <>
      <path d="M24 16 C22 10 26 4 32 4 C38 4 42 10 40 16 Z" fill={DARK} />
      <path d="M19 16 H45 V25 H19 Z" fill={DARK} />
      <path d="M21 25 H43 L46 54 C46 57 44 59 41 59 H23 C20 59 18 57 18 54 Z" fill={GLAZE} />
      <path d="M20 37 H44 L46 54 C46 57 44 59 41 59 H23 C20 59 18 57 18 54 Z" fill={SUN} />
      <Dots at="26,43 33,42 39,45 29,49 36,51 24,53 41,53 32,55" r={1.7} />
    </>
  ),
  salt: (
    <>
      <path d="M20 19 C20 9 25 5 32 5 C39 5 44 9 44 19 Z" fill="#dbe6ea" />
      <path d="M20 19 H44 L49 55 C49 58 47 59 45 59 H19 C17 59 15 58 15 55 Z" fill={GLAZE} />
      <path
        d="M17.500 38 H46.500 L49 55 C49 58 47 59 45 59 H19 C17 59 15 58 15 55 Z"
        fill="#edf4f6"
      />
      <Dots at="27,12 32,10 37,12 24,46 31,44 39,47 28,52 36,53 43,52" r={1.5} />
    </>
  ),
  pepper: (
    <>
      <path d="M36 21 C36 9 47 5 58 8 C57 19 48 25 36 21 Z M36 21 L50 13" fill={LEAF} />
      {[
        [25, 24],
        [14, 34],
        [36, 33],
        [25, 38],
        [48, 38],
        [15, 48],
        [36, 47],
        [48, 51],
        [26, 53],
      ].map(([x, y]) => corn(x!, y!, 5.4))}
    </>
  ),
  'lemon-pepper': (
    <>
      <circle cx="25" cy="25" r="20" fill={SUN} />
      <circle cx="25" cy="25" r="14.500" fill="#fdf0c4" />
      <path d="M25 10.500 V39.500 M12.500 17.500 L37.500 32.500 M37.500 17.500 L12.500 32.500" />
      {[
        [48, 36],
        [38, 47],
        [52, 50],
        [27, 54],
        [42, 58],
      ].map(([x, y]) => corn(x!, y!, 4.8))}
    </>
  ),
  garlic: (
    <>
      <path d="M29 20 C31 14 30 9 29 5 H35 C34 9 34 14 36 20 Z" fill={LEAF} />
      <path
        d="M32 17 C36 24 55 27 55 43 C55 53 46 58 32 58 C18 58 9 53 9 43 C9 27 28 24 32 17 Z"
        fill="#fdf8ef"
      />
      <path
        d="M32 19 C25 30 23 45 27 57 M32 19 C39 30 41 45 37 57 M19 32 C14 40 15 50 19 55 M45 32 C50 40 49 50 45 55"
        strokeWidth="1.800"
      />
    </>
  ),
  onion: (
    <>
      <path
        d="M28 14 C27 10 24 7 21 5 M32 14 V4 M36 14 C37 10 40 7 43 5"
        stroke={GREEN}
        strokeWidth="3.200"
      />
      <path
        d="M32 13 C40 18 57 24 57 38 C57 50 46 56 32 56 C18 56 7 50 7 38 C7 24 24 18 32 13 Z"
        fill="#dcb3cf"
      />
      <path
        d="M32 14 C22 26 20 44 27 55.500 M32 14 C42 26 44 44 37 55.500 M23 20 C14 30 12 42 17 51 M41 20 C50 30 52 42 47 51"
        strokeWidth="1.800"
      />
      <path d="M29 56 L27 60 M32 56 V61 M35 56 L37 60" />
    </>
  ),
  herbs: (
    <>
      <path d="M14 58 C22 44 32 26 50 6" />
      <path
        d="M33 29 C22 29 17 21 18 12 C28 12 34 19 33 29 Z M27 39 C16 41 9 35 8 26 C18 24 26 30 27 39 Z M34 28 C36 39 46 43 55 39 C54 30 45 24 34 28 Z M27 40 C27 51 36 57 46 54 C46 45 38 38 27 40 Z M43 15 C41 9 44 4 50 3 C54 8 51 14 43 15 Z"
        fill={GREEN}
      />
    </>
  ),
  clove: (
    <>
      {cloveNail('translate(22 23) rotate(24)')}
      {cloveNail('translate(45 27) rotate(-14)')}
    </>
  ),
  chili: (
    <>
      <path
        d="M46 16 C46 34 34 50 9 55 C6 55 6 52 9 51 C24 44 31 32 32 16 C34 11 44 11 46 16 Z"
        fill={RED}
      />
      <path d="M31 17 C35 12 43 12 47 17 L43 20 L39 17 L35 20 Z" fill={GREEN} />
      <path d="M39 13 C39 9 41 6 45 5 M25 42 C32 36 36 30 38 24" />
    </>
  ),
  habanero: (
    <>
      <path
        d="M14 24 C16 15 26 15 32 18 C38 15 48 15 50 24 C53 35 44 39 41 46 C39 52 36 57 31 60 C27 54 27 49 23 44 C19 38 12 35 14 24 Z"
        fill={ORANGE}
      />
      <path d="M24 17 L32 21 L40 17 L35 14 H29 Z" fill={GREEN} />
      <path d="M32 15 C32 10 34 7 38 5 M21 26 C20 31 23 35 26 38" />
    </>
  ),
  bouillon: (
    <>
      <path d="M22 13 L39 6 L56 13 L39 20 Z" fill="#fbe0a6" />
      <path d="M22 13 V30 L39 37 V20 Z" fill={GOLD} />
      <path d="M56 13 V30 L39 37 V20 Z" fill={SUN} />
      <path d="M6 35 L23 28 L40 35 L23 42 Z" fill="#fbe0a6" />
      <path d="M6 35 V51 L23 58 V42 Z" fill={GOLD} />
      <path d="M40 35 V51 L23 58 V42 Z" fill={SUN} />
      <path d="M43 57 C41 47 48 41 58 43 C59 52 53 59 43 57 Z M43 57 L52 49" fill={LEAF} />
      <Dots at="12,44 17,50 28,21 33,28 29,48 46,24" />
    </>
  ),
  avocado: (
    <>
      <path
        d="M34 5 C44 6 45 18 50 27 C57 40 49 59 32 59 C15 59 7 41 14 28 C20 18 24 4 34 5 Z"
        fill={GREEN}
      />
      <path
        d="M33 12 C39 13 40 22 44 30 C50 41 44 53 32 53 C20 53 14 41 20 31 C25 23 27 11 33 12 Z"
        fill="#e8f0c0"
      />
      <circle cx="32" cy="39" r="9" fill={BROWN} />
      <path d="M28 36 C29 34 31 33 33 33" stroke={SHELL} />
    </>
  ),
  tomato: (
    <>
      <path
        d="M32 17 C41 11 57 17 57 34 C57 49 46 58 32 58 C18 58 7 49 7 34 C7 17 23 11 32 17 Z"
        fill={RED}
      />
      <path
        d="M32 17 L22 13 L24 20 L17 23 L27 25 L32 31 L37 25 L47 23 L40 20 L42 13 Z"
        fill={GREEN}
      />
      <path d="M32 17 V7 M14 36 C14 42 17 47 21 50" />
    </>
  ),
  cucumber: (
    <>
      <path
        d="M7 41 C3 31 12 22 21 18 L41 8 C51 4 61 14 55 24 C50 34 32 47 21 50 C15 52 9 48 7 41 Z"
        fill={GREEN}
      />
      <ellipse cx="19" cy="37" rx="13" ry="15" transform="rotate(-28 19 37)" fill="#e6f2d3" />
      <Dots at="16,32 21,30 23,37 15,39 19,44" r={1.6} />
      <path d="M36 18 l3 -1 M44 14 l3 0 M42 25 l3 -2 M49 21 l3 -1" strokeWidth="2.600" />
    </>
  ),
} satisfies Record<string, React.ReactNode>;
