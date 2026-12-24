import React from 'react';
import { CORAL, DARK, Dots, GLAZE, LEAF, ORANGE, PINK, RED, SEA, SHELL, Small, SUN } from './glaze';
import { SEAFOOD_ART } from './seafood-art';

const curled = (fill: string) => (
  <>
    <path d="M38 45 L54 38 L50 47 L56 54 L40 52 Z" fill={fill} />
    <path
      d="M45 13 C28 6 9 18 11 36 C13 50 27 57 41 52 L37 42 C29 45 23 40 23 33 C23 26 32 22 41 26 C46 28 50 22 49 18 C48.500 15.500 47 14 45 13 Z"
      fill={fill}
    />
    <path d="M31 10.500 C30 16 31 20 33 23.500 M18 17 C21 20 24 23 26 26 M11 32 C15 31 19 31 23 32 M15 45 C18 42 21 40 24 38 M27 53 C27 49 28 45 30 43" />
  </>
);

const Ring = ({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) => {
  const h = r * 0.46;
  const circle = (q: number) =>
    `M${x - q} ${y} a${q} ${q} 0 1 0 ${2 * q} 0 a${q} ${q} 0 1 0 ${-2 * q} 0 Z`;
  return <path d={`${circle(r)} ${circle(h)}`} fill={fill} fillRule="evenodd" />;
};

const FILLET = 'M7 40 C8 24 30 13 50 16 C59 18 59 27 53 33 C45 42 28 51 15 50 C9 49 7 45 7 40 Z';

const medallion = (x: number, y: number) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 8 V20 C0 29 28 29 28 20 V8" fill={SHELL} />
    <ellipse cx="14" cy="8" rx="14" ry="7.500" fill="#fdf6ea" />
    <path d="M9 7 C11 5 17 5 19 7 M10 11 C13 12.500 16 12.500 18 11" strokeWidth="1.700" />
  </g>
);

export const BOWL = 'M6 33 H58 C57 47 47 55 32 55 C17 55 7 47 6 33 Z';

export const onionRings = (
  <>
    <Ring x={22} y={42} r={15} fill="#efb95a" />
    <Ring x={42} y={24} r={16} fill="#efb95a" />
    <Dots at="11,38 15,51 30,51 34,41 30,17 40,12 53,18 54,31 44,37" />
  </>
);

export const SEA_ART = {
  'shrimp-cooked': curled(CORAL),
  'shrimp-peeled': (
    <>
      <Small x={2} y={1} size={0.6}>
        {curled(PINK)}
      </Small>
      <Small x={24} y={24} size={0.6} turn={18}>
        {curled(PINK)}
      </Small>
    </>
  ),
  'shrimp-dried': (
    <>
      <Small x={17} y={1} size={0.48}>
        {curled(RED)}
      </Small>
      <Small x={2} y={29} size={0.48} turn={-20}>
        {curled(RED)}
      </Small>
      <Small x={32} y={30} size={0.48} turn={30}>
        {curled(RED)}
      </Small>
    </>
  ),
  lobster: (
    <>
      <path d="M26 27 L18 23 M38 27 L46 23 M25 33 L16 34 M39 33 L48 34 M26 37 L18 42 M38 37 L46 42 M30 19 C30 13 27 8 24 5 M34 19 C34 13 37 8 40 5" />
      <path
        d="M18 24 C8 23 5 14 10 6 L14 12 L19 7 C24 13 24 21 18 24 Z M46 24 C56 23 59 14 54 6 L50 12 L45 7 C40 13 40 21 46 24 Z"
        fill={RED}
      />
      <path d="M28 52 L20 60 H44 L36 52 Z" fill={RED} />
      <path
        d="M32 18 C37 18 40 22 40 28 C40 38 38 46 36 53 H28 C26 46 24 38 24 28 C24 22 27 18 32 18 Z"
        fill={RED}
      />
      <path d="M25 36 H39 M26 42 H38 M27 47.500 H37" />
      <Dots at="29,24 35,24" r={1.8} />
    </>
  ),
  'crab-meat': (
    <>
      <path d="M38 27 C33 16 39 7 48 6 L46 13 L54 11 C58 19 52 28 44 30 Z" fill={CORAL} />
      <path d="M11 33 C10 25 17 22 22 25 C24 18 33 18 36 24 C42 21 51 25 53 33 Z" fill="#fdf6ea" />
      <path
        d="M17 30 L22 27 M27 25 L31 22 M30 30 L36 28 M43 29 L47 28"
        stroke={RED}
        strokeWidth="2.800"
      />
      <path d={BOWL} fill={GLAZE} />
      <path d="M8 40 H56" stroke={SEA} strokeWidth="5" />
      <path d={BOWL} />
    </>
  ),
  'red-fish': (
    <>
      <path
        d="M17 23 L20 13 L25 18 L29 11 L33 17 L38 13 L42 26 Z M27 45 L31 54 L38 44 Z"
        fill={ORANGE}
      />
      <path
        d="M6 33 C14 18 34 15 46 28 L58 19 C55 28 55 38 58 47 L46 38 C34 50 14 48 6 33 Z"
        fill={RED}
      />
      <path d="M21 23 C26 30 26 37 21 44" />
      <path
        d="M30 28 c4 0 4 6 0 6 M37 28 c4 0 4 6 0 6 M33 35 c4 0 4 6 0 6 M52 28 L48 31 M52 38 L48 35"
        strokeWidth="1.800"
      />
      <Dots at="14,30" r={2.1} />
    </>
  ),
  mojarra: (
    <>
      <path d="M19 18 C25 6 38 8 44 26 Z M27 50 L31 58 L38 47 Z" fill={LEAF} />
      <path
        d="M7 33 C12 14 36 11 46 29 L57 20 C54 28 54 38 57 46 L46 37 C36 55 12 52 7 33 Z"
        fill="#c8d9d0"
      />
      <path d="M21 20 C26 28 26 38 21 46" />
      <path d="M30 20 C32 28 32 38 30 46 M37 24 C39 29 39 37 37 42" strokeWidth="1.800" />
      <Dots at="14.500,29" r={2.2} />
    </>
  ),
  catfish: (
    <>
      <path d="M23 25 L28 14 L34 26 Z M26 43 L30 52 L36 41 Z" fill={DARK} />
      <path
        d="M5 34 C10 23 27 21 43 29 L57 20 C54 28 54 38 58 46 L43 38 C28 47 10 45 5 34 Z"
        fill="#b4c4c6"
      />
      <path d="M9 40 C5 44 5 49 8 53 M15 43 C14 49 16 54 20 56 M7 28 C3 25 2 20 4 15 M5 34 C8 36 11 36 14 35" />
      <path d="M23 27 C26 32 26 37 23 42" />
      <Dots at="15,30" r={2.1} />
    </>
  ),
  shark: (
    <>
      <path d="M24 24 L33 8 L39 26 Z M24 39 L18 53 L35 41 Z" fill="#9db4bf" />
      <path
        d="M4 32 C14 21 32 19 47 28 L59 13 C56 25 56 34 60 48 L47 36 C32 45 14 43 4 32 Z"
        fill="#9db4bf"
      />
      <path d="M5 33.500 C16 38 32 38 47 35.500 C33 45 15 43 5 33.500 Z" fill={GLAZE} />
      <path d="M22 26 V34 M26.500 25.500 V35 M8 35 C10 37 13 37 15 36" />
      <Dots at="14,29" r={2} />
    </>
  ),
  marlin: (
    <>
      <path d="M22 27 C22 11 35 8 47 27 Z M30 40 L32 50 L40 39 Z" fill="#4e8fb4" />
      <path
        d="M2 31 L19 28 C30 21 42 23 50 30 L60 18 C57 27 57 37 61 47 L50 36 C42 43 29 43 19 35 Z"
        fill={SEA}
      />
      <path d="M2 31 L19 35 M29 25 C32 30 32 35 29 39 M29 20 V25 M36 17 V24" />
      <Dots at="23,30.500" r={2} />
    </>
  ),
  salmon: (
    <>
      <path d={FILLET} fill="#f58f63" />
      <path d="M12 43 C25 41 40 33 52 22" stroke={GLAZE} strokeWidth="2.600" />
      <path
        d="M17 32 C21 34 22 37 22 41 M26 26 C30 28 32 32 32 37 M36 21 C40 23 42 27 42 31 M24 46 C24 44 23 43 22 42 M34 41 C34 39 33 38 32 37"
        stroke={GLAZE}
        strokeWidth="2.600"
      />
      <path d={FILLET} />
    </>
  ),
  tuna: (
    <>
      <path d="M7 27 V41 C16 53 46 51 57 38 V23 Z" fill="#c9545f" />
      <path d="M7 27 C13 14 46 10 57 23 C50 37 17 40 7 27 Z" fill="#e58089" />
      <path
        d="M17 27 C25 21 39 19 47 22 M22 32 C30 28 40 26 48 28"
        stroke={GLAZE}
        strokeWidth="2.400"
      />
    </>
  ),
  steak: (
    <>
      <path
        d="M32 8 C48 8 58 20 56 34 C55 45 48 56 40 57 C38 50 36 46 32 46 C28 46 26 50 24 57 C16 56 9 45 8 34 C6 20 16 8 32 8 Z"
        fill={PINK}
      />
      <path d="M32 31 V41 M26 24 C20 21 16 26 15 33 M38 24 C44 21 48 26 49 33 M25 33 C21 34 19 38 19 43 M39 33 C43 34 45 38 45 43" />
      <circle cx="32" cy="26" r="4.500" fill={GLAZE} />
    </>
  ),
  'squid-rings': (
    <>
      <Ring x={20} y={24} r={15} fill="#fdf1e6" />
      <Ring x={44} y={30} r={14} fill="#fdf1e6" />
      <Ring x={27} y={46} r={13} fill="#fdf1e6" />
    </>
  ),
  sack: (
    <>
      <path d="M17 7 C22 12 42 12 47 7 L43 20 H21 Z" fill={SHELL} />
      <path
        d="M21 20 H43 C55 28 58 44 53 57 C44 61 20 61 11 57 C6 44 9 28 21 20 Z"
        fill="#e6cf9f"
      />
      <path
        d="M13 32 L32 59 M23 21 L48 58 M37 21 L55 45 M51 32 L32 59 M41 21 L16 58 M27 21 L9 45"
        strokeWidth="1.700"
      />
      <path d="M19 20 H45" strokeWidth="3.600" />
    </>
  ),
  mussel: (
    <>
      <path d="M12 53 C32 62 56 48 59 25 C59 17 54 13 49 16 Z" fill={ORANGE} />
      <path d="M12 53 C4 35 18 9 45 7 C56 7 58 17 52 26 C44 41 29 54 12 53 Z" fill="#5f8296" />
      <path d="M16 46 C15 32 28 17 44 14 M23 47 C24 38 34 27 47 22" strokeWidth="1.800" />
    </>
  ),
  scallop: (
    <>
      {medallion(30, 6)}
      {medallion(4, 25)}
    </>
  ),
  snail: (
    <>
      <path d="M7 54 C15 44 34 60 58 50 C60 54 57 58 52 58 H12 C9 58 7 57 7 54 Z" fill={SHELL} />
      <path d="M12 50 C4 33 14 10 35 8 C51 7 61 21 56 36 C52 48 34 55 12 50 Z" fill={SUN} />
      <path d="M12 50 C24 50 47 45 47 29 C47 18 32 15 26 25 C21 34 32 40 37 32" />
      <path d="M22 13 L26 19 M41 9 L40 16 M56 22 L48 25" strokeWidth="1.800" />
    </>
  ),
  'seafood-mix': (
    <>
      <Small x={2} y={2} size={0.52}>
        {SEAFOOD_ART.clam}
      </Small>
      <Small x={29} y={-1} size={0.58} turn={12}>
        {curled(CORAL)}
      </Small>
      <Ring x={30} y={29} r={8.5} fill="#fdf1e6" />
      <path d={BOWL} fill={GLAZE} />
      <path d="M8 41 H56" stroke="#1b6f96" strokeWidth="5" />
      <path d={BOWL} />
    </>
  ),
} satisfies Record<string, React.ReactNode>;
