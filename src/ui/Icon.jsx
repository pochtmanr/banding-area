// Small stroke icons, 20px grid, currentColor.
const P = {
  play: <path d="M7 4.5v11l9-5.5z" fill="currentColor" stroke="none" />,
  pause: (
    <g fill="currentColor" stroke="none">
      <rect x="5.5" y="4.5" width="3.2" height="11" rx="1" />
      <rect x="11.3" y="4.5" width="3.2" height="11" rx="1" />
    </g>
  ),
  step: (
    <g>
      <path d="M5 4.5v11l7.5-5.5z" fill="currentColor" stroke="none" />
      <path d="M15 4.5v11" />
    </g>
  ),
  back: (
    <g>
      <path d="M15 4.5v11L7.5 10z" fill="currentColor" stroke="none" />
      <path d="M5 4.5v11" />
    </g>
  ),
  restart: <path d="M4.5 10a5.5 5.5 0 1 0 1.7-4M4.5 3.5v3h3" />,
  expand: <path d="M4 8V4h4M16 8V4h-4M4 12v4h4M16 12v4h-4" />,
  shrink: <path d="M8 4v4H4M12 4v4h4M8 16v-4H4M12 16v-4h4" />,
  print: (
    <g>
      <path d="M6 7V3.5h8V7" />
      <rect x="3.5" y="7" width="13" height="6.5" rx="1.5" />
      <path d="M6 11.5h8v5H6z" />
    </g>
  ),
  close: <path d="M5 5l10 10M15 5L5 15" />,
  minus: <path d="M5 10h10" />,
  plus: <path d="M5 10h10M10 5v10" />,
  cube: <path d="M10 2.8l6.2 3.6v7.2L10 17.2l-6.2-3.6V6.4zM10 10l6.2-3.6M10 10v7.2M10 10L3.8 6.4" />,
  box: (
    <g>
      <rect x="4" y="3.5" width="12" height="9.5" rx="1.2" />
      <path d="M8.5 3.5v3.5h3V3.5M3 15.5h14M5 15.5v1.5M10 15.5v1.5M15 15.5v1.5" />
    </g>
  ),
  plan: (
    <g>
      <rect x="3.5" y="4" width="13" height="12" rx="1.5" />
      <path d="M8 4v12M12 4v12" />
    </g>
  ),
  chevronUp: <path d="M5 12l5-5 5 5" />,
  chevronLeft: <path d="M12 5l-5 5 5 5" />,
  chevronRight: <path d="M8 5l5 5-5 5" />,
  story: <path d="M3.5 4.5c2.2-.6 4.4-.3 6.5 1v10.5c-2.1-1.3-4.3-1.6-6.5-1zM16.5 4.5c-2.2-.6-4.4-.3-6.5 1v10.5c2.1-1.3 4.3-1.6 6.5-1z" />,
  numbers: <path d="M4 16V9.5M8 16V5M12 16v-8M16 16V3.5M3 16.5h14" />,
  sliders: <path d="M4 6h7M15 6h1M4 14h1M9 14h7M13 4v4M7 12v4" />,
  chevronDown: <path d="M5 8l5 5 5-5" />,
  more: (
    <g fill="currentColor" stroke="none">
      <circle cx="10" cy="4.5" r="1.6" />
      <circle cx="10" cy="10" r="1.6" />
      <circle cx="10" cy="15.5" r="1.6" />
    </g>
  ),
};

export default function Icon({ name, size = 18 }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {P[name]}
    </svg>
  );
}
