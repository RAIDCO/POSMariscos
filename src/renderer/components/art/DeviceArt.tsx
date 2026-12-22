import React from 'react';
import type { HardwareDevice } from '../hardware/hardware-settings';

const SEA = '#bcd0f2';
const SUN = '#f5ca5c';
const GLAZE = '#ffffff';
const CORAL = '#f4a48f';

/** The four machines of the counter, drawn like the products. */
const ART: Record<HardwareDevice, React.ReactNode> = {
  scale: (
    <>
      <path d="M16 13 C16 8 25 6 32 6 C40 6 48 8 48 13 Z" fill={CORAL} />
      <path d="M6 13 H58 L55 20 H9 Z" fill={SEA} />
      <path d="M28 20 H36 V27 H28 Z" fill={GLAZE} />
      <path d="M14 27 H50 L56 56 H8 Z" fill={SUN} />
      <path d="M20 33 H44 V43 H20 Z" fill={GLAZE} />
      <path d="M25 38 H28 M32 38 H39 M22 50 H25 M31 50 H34 M40 50 H43" />
    </>
  ),
  scanner: (
    <>
      <path
        d="M8 12 L34 7 C40 6 45 10 46 15 C47 20 44 24 39 25 L34 26 L40 52 C41 56 38 58 35 58 H30 C27 58 25 57 24 54 L18 29 L12 30 Z"
        fill={SEA}
      />
      <path d="M8 12 L12 30 L17 29 L13 11 Z" fill={SUN} />
      <path d="M28 31 C32 31 33 34 32 38" />
      <path d="M4 14 L1 11 M4 21 H0.500 M5 28 L2 31" />
      <path d="M50 34 V56 M54 34 V56 M57.500 34 V56 M46.500 34 V56" strokeWidth="2.400" />
    </>
  ),
  printer: (
    <>
      <path d="M18 24 V5 L22 8 L26 5 L30 8 L34 5 L38 8 L42 5 L46 8 V24" fill={GLAZE} />
      <path d="M24 14 H38 M24 19 H33" />
      <path
        d="M11 24 H53 C56 24 58 26 58 29 V52 C58 55 56 57 53 57 H11 C8 57 6 55 6 52 V29 C6 26 8 24 11 24 Z"
        fill={SEA}
      />
      <path d="M14 31 H50 M16 57 V45 H40 V57" />
      <circle cx="49" cy="46" r="2.500" fill={SUN} />
    </>
  ),
  drawer: (
    <>
      <path d="M9 12 H55 V30 H9 Z" fill={SEA} />
      <path d="M5 30 H59 L56 54 H8 Z" fill={SUN} />
      <path d="M14 22 H26 M27 45 H37 M13 37 H51" />
      <circle cx="46" cy="21" r="4.500" fill={GLAZE} />
      <path d="M17 12 V6 H37 V12" fill="#aacd80" />
      <circle cx="27" cy="9.500" r="1.200" fill="currentColor" />
    </>
  ),
};

export function DeviceArt({
  device,
  className = 'h-16 w-16',
}: {
  device: HardwareDevice;
  className?: string | undefined;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`shrink-0 text-cobalt ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ART[device]}
    </svg>
  );
}
