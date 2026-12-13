type OdysseyMarkProps = {
  size?: number;
  className?: string;
  label?: string;
};

/**
 * The Odyssey mark combines an orbital path with a musical note. It remains
 * legible from a 16px favicon through the main product lockup.
 */
export function OdysseyMark({
  size = 40,
  className,
  label = "Odyssey Tracker",
}: OdysseyMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label={label}
      className={className}
    >
      <defs>
        <linearGradient id="odyssey-mark-bg" x1="6" y1="4" x2="43" y2="46" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8B5CF6" />
          <stop offset="0.55" stopColor="#4338CA" />
          <stop offset="1" stopColor="#172554" />
        </linearGradient>
        <linearGradient id="odyssey-mark-orbit" x1="8" y1="10" x2="40" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F7DE96" />
          <stop offset="1" stopColor="#C9A84C" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#odyssey-mark-bg)" />
      <path
        d="M7.25 27.3C8.8 18.8 16.1 12.2 24.95 12.2C33.2 12.2 39.35 17.45 40.5 24.5"
        stroke="url(#odyssey-mark-orbit)"
        strokeWidth="2.15"
        strokeLinecap="round"
      />
      <path
        d="M40.55 28.05C38.9 36.45 31.75 42.15 23.25 41.65C15.75 41.2 9.5 36.45 7.45 29.95"
        stroke="#DDD6FE"
        strokeOpacity="0.78"
        strokeWidth="1.55"
        strokeLinecap="round"
      />
      <circle cx="10.4" cy="26.85" r="2.15" fill="#F7DE96" />
      <path
        d="M28.2 15.1V29.2C26.95 28.42 25.48 28 23.95 28C20.25 28 17.25 30.35 17.25 33.25C17.25 36.15 20.25 38.1 23.95 38.1C27.65 38.1 30.65 35.78 30.65 32.88V20.45L36.2 18.75V27.05C34.98 26.35 33.58 25.98 32.1 25.98C30.1 25.98 28.36 26.72 27.2 27.85V17.05L37.6 13.3V29.1"
        fill="#FFFDF7"
      />
    </svg>
  );
}

