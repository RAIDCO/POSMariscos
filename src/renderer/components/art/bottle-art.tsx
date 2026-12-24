import React from 'react';
import { BROWN, DARK, Dots, GLAZE, GOLD, GREEN, LEAF, ORANGE, RED, SHELL, SUN } from './glaze';

const chili = (fill: string) => (
  <>
    <path d="M25 46 C33 49 39 44 40 37 C34 37 26 39 25 46 Z" fill={fill} />
    <path d="M40 37 L42 35" />
  </>
);
const drop = (fill: string) => (
  <path
    d="M32 35 C36 40 38 42 38 45 C38 48 35 49.500 32 49.500 C29 49.500 26 48 26 45 C26 42 28 40 32 35 Z"
    fill={fill}
  />
);
const lantern = (fill: string) => (
  <>
    <path d="M26 39 C28 36 36 36 38 39 C40 43 35 45 32 50 C29 45 24 43 26 39 Z" fill={fill} />
    <path d="M32 37 V34" />
  </>
);

/** The slim bottle with a neck that most hot sauces come in. */
const slim = (body: string, cap: string, mark: React.ReactNode) => (
  <>
    <path d="M27 5 H37 V12 H27 Z" fill={cap} />
    <path
      d="M28 12 H36 C36 20 45 21 45 30 V54 C45 58 42 59 40 59 H24 C22 59 19 58 19 54 V30 C19 21 28 20 28 12 Z"
      fill={body}
    />
    <path d="M19 33 H45 V52 H19 Z" fill={GLAZE} />
    {mark}
  </>
);

/** Soft plastic with a pointed tip. */
const squeeze = (body: string, cap: string, mark: React.ReactNode) => (
  <>
    <path d="M30 4 H34 L36 12 H28 Z" fill={cap} />
    <path d="M22 12 H42 V19 H22 Z" fill={cap} />
    <path
      d="M21 19 H43 C47 24 47 29 45.500 33 C44.500 37 44.500 41 46 45 V55 C46 58 44 60 41 60 H23 C20 60 18 58 18 55 V45 C19.500 41 19.500 37 18.500 33 C17 29 17 24 21 19 Z"
      fill={body}
    />
    {mark}
  </>
);

const jar = (body: string, lid: string, mark: React.ReactNode) => (
  <>
    <path d="M17 7 H47 V17 H17 Z" fill={lid} />
    <path
      d="M19 17 H45 C49 19 51 22 51 27 V52 C51 56 48 59 44 59 H20 C16 59 13 56 13 52 V27 C13 22 15 19 19 17 Z"
      fill={body}
    />
    {mark}
  </>
);

const tall = (body: string, cap: string, mark: React.ReactNode) => (
  <>
    <path d="M27 4 H37 V11 H27 Z" fill={cap} />
    <path
      d="M28 11 H36 V20 C36 24 43 25 43 32 V55 C43 58 41 60 38 60 H26 C23 60 21 58 21 55 V32 C21 25 28 24 28 20 Z"
      fill={body}
    />
    {mark}
  </>
);

const tomato = (y: number) => (
  <>
    <circle cx="32" cy={y} r="6.500" fill={RED} />
    <path
      d={`M32 ${y - 6.5} l-3.500 -2 M32 ${y - 6.5} l3.500 -2`}
      stroke={GREEN}
      strokeWidth="2.600"
    />
  </>
);

const canBody = (fill: string) => (
  <>
    <path d="M11 17 V47 C11 53 20 57 32 57 C44 57 53 53 53 47 V17" fill={GLAZE} />
    <path
      d="M11 24 C11 30 20 34 32 34 C44 34 53 30 53 24 V43 C53 49 44 53 32 53 C20 53 11 49 11 43 Z"
      fill={fill}
    />
    <ellipse cx="32" cy="17" rx="21" ry="9.500" fill="#dbe6ea" />
    <ellipse cx="32" cy="17" rx="14" ry="5.500" strokeWidth="1.700" />
  </>
);

export const BOTTLE_ART = {
  'sauce-red': slim(RED, GLAZE, chili(RED)),
  'sauce-green': slim(GREEN, SUN, lantern(GREEN)),
  'sauce-orange': slim(ORANGE, GLAZE, lantern(ORANGE)),
  'sauce-black': slim(DARK, RED, drop(DARK)),
  'sauce-big': (
    <>
      <path d="M25 3 H39 V10 H25 Z" fill={DARK} />
      <path
        d="M27 10 H37 V15 C37 20 50 21 50 30 V55 C50 58 48 60 45 60 H19 C16 60 14 58 14 55 V30 C14 21 27 20 27 15 Z"
        fill={RED}
      />
      <path d="M14 31 H50 V53 H14 Z" fill={SUN} />
      <path d="M22 47 C33 51 42 45 43 36 C35 36 24 38 22 47 Z" fill={RED} />
      <path d="M43 36 L46 34" />
    </>
  ),
  'sauce-tiny': (
    <>
      <path d="M27 14 H37 V22 H27 Z" fill={RED} />
      <path
        d="M29 22 H35 V27 C35 31 42 32 42 38 V54 C42 57 40 59 37 59 H27 C24 59 22 57 22 54 V38 C22 32 29 31 29 27 Z"
        fill={RED}
      />
      <path d="M32 36 L40 45 L32 54 L24 45 Z" fill={GLAZE} />
      <path d="M29 45 H35" />
    </>
  ),
  sriracha: squeeze(
    RED,
    GREEN,
    <>
      <circle cx="32" cy="40" r="9" fill={GLAZE} />
      <path d="M27 42 C31 44 36 41 37 36 C32 36 27 38 27 42 Z" fill={RED} strokeWidth="1.900" />
    </>,
  ),
  'squeeze-red': squeeze(RED, GLAZE, <path d="M20 32 H44 L45 47 H19 Z" fill={SUN} />),
  'squeeze-brown': squeeze(
    '#9a5a3c',
    DARK,
    <>
      <path d="M20 32 H44 L45 48 H19 Z" fill={GLAZE} />
      <path d="M32 34 C36 38 38 40 37 43 C36 46 28 46 27 43 C26 40 30 39 32 34 Z" fill={ORANGE} />
    </>,
  ),
  mustard: squeeze(
    SUN,
    RED,
    <>
      <path d="M20 32 H44 L45 47 H19 Z" fill={GLAZE} />
      <path d="M24 40 C27 36 30 44 33 40 S38 38 40 40" />
    </>,
  ),
  ketchup: squeeze(
    RED,
    GLAZE,
    <>
      <path d="M20 31 H44 L45 49 H19 Z" fill={GLAZE} />
      {tomato(41)}
    </>,
  ),
  mayo: (
    <>
      <path d="M26 5 H38 V13 H26 Z" fill={RED} />
      <path
        d="M27 13 H37 C38 21 49 22 50 33 L47 56 C47 58 45 60 43 60 H21 C19 60 17 58 17 56 L14 33 C15 22 26 21 27 13 Z"
        fill="#fdf3dc"
      />
      <ellipse cx="32" cy="42" rx="11" ry="9" fill={GLAZE} />
      <circle cx="32" cy="42" r="4" fill={SUN} />
    </>
  ),
  dressing: (
    <>
      <path d="M24 4 H40 V13 H24 Z" fill={LEAF} />
      <path
        d="M26 13 H38 C38 20 47 21 47 30 C47 34 44 36 44 40 C44 44 47 46 47 50 V55 C47 58 45 60 42 60 H22 C19 60 17 58 17 55 V50 C17 46 20 44 20 40 C20 36 17 34 17 30 C17 21 26 20 26 13 Z"
        fill="#fdf3dc"
      />
      <path d="M25 47 C22 36 30 30 41 31 C41 42 35 49 25 47 Z" fill={LEAF} />
      <path d="M25 47 L35 37" />
    </>
  ),
  'jar-chili': jar(
    RED,
    SUN,
    <>
      <path
        d="M13 38 C20 34 26 42 33 38 S45 34 51 38 V52 C51 56 48 59 44 59 H20 C16 59 13 56 13 52 Z"
        fill="#a8432f"
      />
      <Dots at="21,28 29,31 37,27 44,31 25,24" />
      <path d="M21 47 l3 -2 M30 51 l3 1 M39 46 l3 2 M44 53 l2 -2" stroke={SUN} strokeWidth="3" />
    </>,
  ),
  'jar-tomato': jar(
    RED,
    GLAZE,
    <>
      <path d="M13 29 H51 V51 H13 Z" fill={GLAZE} />
      {tomato(41)}
    </>,
  ),
  'jar-cream': jar(
    '#fdf3dc',
    RED,
    <>
      <path d="M13 29 H51 V50 H13 Z" fill={SUN} />
      <path
        d="M23 45 C23 36 29 33 32 33 C35 33 41 36 41 45 Z M32 33 V45 M27.500 35 V45 M36.500 35 V45"
        fill={GLAZE}
        strokeWidth="1.800"
      />
    </>,
  ),
  soy: (
    <>
      <path d="M24 7 H40 L44 17 H20 Z" fill={RED} />
      <path
        d="M26 17 H38 C38 28 51 37 51 49 C51 56 46 60 40 60 H24 C18 60 13 56 13 49 C13 37 26 28 26 17 Z"
        fill="#7a4a35"
      />
      <path d="M22 39 H42 V52 H22 Z" fill={GLAZE} />
      <path d="M27 43 H37 M27 48 H34" />
    </>
  ),
  'sauce-asian': tall(
    '#7a4a35',
    RED,
    <>
      <path d="M21 34 H43 V53 H21 Z" fill={GLAZE} />
      <circle cx="32" cy="43.500" r="5" fill={RED} />
    </>,
  ),
  vinegar: tall(
    '#f3ecd0',
    GREEN,
    <>
      <path d="M21 34 H43 V53 H21 Z" fill={GLAZE} />
      <path
        d="M32 51 V38 M32 42 C28 42 27 39 27 36.500 C30 36.500 32 39 32 42 Z M32 47 C36 47 37 44 37 41.500 C34 41.500 32 44 32 47 Z"
        fill={SUN}
        strokeWidth="1.700"
      />
    </>,
  ),
  oil: tall(
    GOLD,
    DARK,
    <>
      <path d="M21 34 H43 V53 H21 Z" fill={GLAZE} />
      <path
        d="M32 36 C35 40 37 42 37 45 C37 48 35 50 32 50 C29 50 27 48 27 45 C27 42 29 40 32 36 Z"
        fill={GOLD}
      />
    </>,
  ),
  can: canBody(SHELL),
  'can-chipotle': (
    <>
      {canBody(RED)}
      <path d="M20 46 C30 51 42 48 44 38 C35 38 22 38 20 46 Z" fill={BROWN} />
      <path d="M44 38 L47 36" />
    </>
  ),
} satisfies Record<string, React.ReactNode>;
