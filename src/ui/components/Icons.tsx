/** Authored icon set: 20px grid, 1.5 stroke, round joins. */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconDrop = (p: P) => (
  <Svg {...p}>
    <path d="M10 2.75c2.9 3.4 4.75 6.05 4.75 8.5a4.75 4.75 0 0 1-9.5 0c0-2.45 1.85-5.1 4.75-8.5Z" />
  </Svg>
);
export const IconImage = (p: P) => (
  <Svg {...p}>
    <rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2" />
    <circle cx="7.25" cy="8" r="1.35" />
    <path d="m3.5 14.5 4.25-4 3 2.75 2.5-2.25 3.75 3.5" />
  </Svg>
);
export const IconPalette = (p: P) => (
  <Svg {...p}>
    <path d="M10 2.75a7.25 7.25 0 0 0 0 14.5c1.1 0 1.6-.8 1.3-1.7-.35-1 .2-2.05 1.35-2.05h1.5a3.1 3.1 0 0 0 3.1-3.1c0-4.2-3.25-7.65-7.25-7.65Z" />
    <circle cx="6.4" cy="9.4" r="1" fill="currentColor" stroke="none" />
    <circle cx="8.6" cy="6.1" r="1" fill="currentColor" stroke="none" />
    <circle cx="12.4" cy="6.3" r="1" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconLibrary = (p: P) => (
  <Svg {...p}>
    <rect x="2.75" y="2.75" width="6" height="6" rx="1.25" />
    <rect x="11.25" y="2.75" width="6" height="6" rx="1.25" />
    <rect x="2.75" y="11.25" width="6" height="6" rx="1.25" />
    <rect x="11.25" y="11.25" width="6" height="6" rx="1.25" />
  </Svg>
);
export const IconSun = (p: P) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="3.25" />
    <path d="M10 2.5v1.5M10 16v1.5M2.5 10H4M16 10h1.5M4.7 4.7l1.05 1.05M14.25 14.25l1.05 1.05M4.7 15.3l1.05-1.05M14.25 5.75l1.05-1.05" />
  </Svg>
);
export const IconMoon = (p: P) => (
  <Svg {...p}>
    <path d="M16.25 12.2A6.75 6.75 0 0 1 7.8 3.75a6.75 6.75 0 1 0 8.45 8.45Z" />
  </Svg>
);
export const IconAuto = (p: P) => (
  <Svg {...p}>
    <circle cx="10" cy="10" r="7.25" />
    <path d="M10 2.75v14.5a7.25 7.25 0 0 0 0-14.5Z" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconCopy = (p: P) => (
  <Svg {...p}>
    <rect x="6.75" y="6.75" width="10.5" height="10.5" rx="2" />
    <path d="M13.25 6.75V4.75a2 2 0 0 0-2-2h-6.5a2 2 0 0 0-2 2v6.5a2 2 0 0 0 2 2h2" />
  </Svg>
);
export const IconBookmark = (p: P) => (
  <Svg {...p}>
    <path d="M5.25 3.75a1 1 0 0 1 1-1h7.5a1 1 0 0 1 1 1v13.5L10 13.75l-4.75 3.5Z" />
  </Svg>
);
export const IconPlus = (p: P) => (
  <Svg {...p}>
    <path d="M10 4v12M4 10h12" />
  </Svg>
);
export const IconClose = (p: P) => (
  <Svg {...p}>
    <path d="m5 5 10 10M15 5 5 15" />
  </Svg>
);
export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
  </Svg>
);
export const IconSearch = (p: P) => (
  <Svg {...p}>
    <circle cx="8.75" cy="8.75" r="5.5" />
    <path d="m13 13 4 4" />
  </Svg>
);
export const IconUpload = (p: P) => (
  <Svg {...p}>
    <path d="M10 13V3.5M6 7.25 10 3.25l4 4M3.75 12.5v2.75a2 2 0 0 0 2 2h8.5a2 2 0 0 0 2-2V12.5" />
  </Svg>
);
export const IconDownload = (p: P) => (
  <Svg {...p}>
    <path d="M10 3.25v9.5M6 8.75l4 4 4-4M3.75 12.5v2.75a2 2 0 0 0 2 2h8.5a2 2 0 0 0 2-2V12.5" />
  </Svg>
);
export const IconTrash = (p: P) => (
  <Svg {...p}>
    <path d="M3.75 5.5h12.5M8 5.5V3.75h4V5.5M5.25 5.5l.7 10.6a1.25 1.25 0 0 0 1.25 1.15h5.6a1.25 1.25 0 0 0 1.25-1.15l.7-10.6" />
  </Svg>
);
export const IconPencil = (p: P) => (
  <Svg {...p}>
    <path d="M12.6 4.15 15.85 7.4M3.75 16.25l.75-3.5 9.1-9.1a1.4 1.4 0 0 1 2 0l1.25 1.25a1.4 1.4 0 0 1 0 2l-9.1 9.1Z" />
  </Svg>
);
export const IconArrowLeft = (p: P) => (
  <Svg {...p}>
    <path d="M16 10H4.5M9 5.25 4.25 10 9 14.75" />
  </Svg>
);
export const IconRefresh = (p: P) => (
  <Svg {...p}>
    <path d="M16.25 10a6.25 6.25 0 1 1-1.85-4.45M16.5 3.5v3.5H13" />
  </Svg>
);
export const IconKeyboard = (p: P) => (
  <Svg {...p}>
    <rect x="2.25" y="5" width="15.5" height="10" rx="2" />
    <path d="M5.5 8.25h.01M8.5 8.25h.01M11.5 8.25h.01M14.5 8.25h.01M6.5 11.75h7" />
  </Svg>
);
export const IconEyedropper = (p: P) => (
  <Svg {...p}>
    <path d="m11.25 5.25 3.5 3.5M3.25 16.75l1.5-.25 7.75-7.75-2.25-2.25-7.75 7.75Z" />
    <path d="m12.75 3.75 1.1-1.1a1.6 1.6 0 0 1 2.25 0l1.25 1.25a1.6 1.6 0 0 1 0 2.25l-1.1 1.1" />
  </Svg>
);
export const IconChevronDown = (p: P) => (
  <Svg {...p}>
    <path d="m5.5 8 4.5 4.5L14.5 8" />
  </Svg>
);
export const IconPicker = (p: P) => (
  <Svg {...p}>
    <rect x="2.75" y="2.75" width="11" height="11" rx="1.5" />
    <path d="M16.75 2.75v11" />
    <circle cx="10.5" cy="6" r="1.5" />
  </Svg>
);
export const IconFile = (p: P) => (
  <Svg {...p}>
    <path d="M11.25 2.75h-5.5a1.5 1.5 0 0 0-1.5 1.5v11.5a1.5 1.5 0 0 0 1.5 1.5h8.5a1.5 1.5 0 0 0 1.5-1.5V7.25Z" />
    <path d="M11.25 2.75v4.5h4.5" />
  </Svg>
);
