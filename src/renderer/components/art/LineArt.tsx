import React from 'react';

/** Small drawings for the menu and lists: same hand as ProductArt, on a 32 × 32 grid. */
const ART = {
  basket: (
    <>
      <path className="glaze" d="M4 13 H28 L25 27 H7 Z" />
      <path d="M4 13 H28 L25 27 H7 Z M10 13 L14 4.500 M22 13 L18 4.500 M12 17.500 L13 23 M20 17.500 L19 23 M16 17.500 V23" />
    </>
  ),
  fridge: (
    <>
      <rect className="glaze" x="7.500" y="3" width="17" height="24.500" rx="3" />
      <path d="M10.500 3 H21.500 A3 3 0 0 1 24.500 6 V24.500 A3 3 0 0 1 21.500 27.500 H10.500 A3 3 0 0 1 7.500 24.500 V6 A3 3 0 0 1 10.500 3 Z M7.500 12.500 H24.500 M11.500 7 V9.500 M11.500 16 V21 M10.500 27.500 V29.500 M21.500 27.500 V29.500" />
    </>
  ),
  notebook: (
    <>
      <rect className="glaze" x="7" y="4" width="19" height="24" rx="2.500" />
      <path d="M9.500 4 H23.500 A2.500 2.500 0 0 1 26 6.500 V25.500 A2.500 2.500 0 0 1 23.500 28 H9.500 A2.500 2.500 0 0 1 7 25.500 V6.500 A2.500 2.500 0 0 1 9.500 4 Z M4.500 9.500 H9 M4.500 16 H9 M4.500 22.500 H9 M14 10.500 H21.500 M14 15.500 H21.500 M14 20.500 H18" />
    </>
  ),
  bag: (
    <>
      <path className="glaze" d="M6.500 11 H25.500 L27 28 H5 Z" />
      <path d="M6.500 11 H25.500 L27 28 H5 Z M11.500 15 V9 A4.500 4.500 0 0 1 20.500 9 V15 M12 21.500 L15 24 L20.500 18.500" />
    </>
  ),
  register: (
    <>
      <path className="glaze" d="M4 17 H28 V27.500 H4 Z" />
      <path d="M4 17 H28 V27.500 H4 Z M7 17 L9 8.500 H23 L25 17 M12.500 4 H19.500 V8.500 M13 22.250 H19 M13 12.750 H19" />
    </>
  ),
  dials: (
    <>
      <circle className="glaze" cx="11" cy="9" r="3.500" />
      <circle className="glaze" cx="21" cy="16.500" r="3.500" />
      <circle className="glaze" cx="13" cy="24" r="3.500" />
      <path d="M4 9 H7.500 M14.500 9 H28 M4 16.500 H17.500 M24.500 16.500 H28 M4 24 H9.500 M16.500 24 H28" />
      <circle cx="11" cy="9" r="3.500" />
      <circle cx="21" cy="16.500" r="3.500" />
      <circle cx="13" cy="24" r="3.500" />
    </>
  ),
  scale: (
    <>
      <path className="glaze" d="M7.500 13.500 H24.500 L27.500 27.500 H4.500 Z" />
      <path d="M3.500 8.500 H28.500 M16 8.500 V13.500 M7.500 13.500 H24.500 L27.500 27.500 H4.500 Z M11.500 18 H20.500 V22.500 H11.500 Z" />
    </>
  ),
} as const;

export type LineArtId = keyof typeof ART;

export function LineArt({
  name,
  filled = false,
  className = 'h-7 w-7',
}: {
  name: LineArtId;
  /** Paints the glaze under the outline, for the section that is open. */
  filled?: boolean | undefined;
  className?: string | undefined;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 32 32"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-filled={filled}
    >
      {ART[name]}
    </svg>
  );
}
