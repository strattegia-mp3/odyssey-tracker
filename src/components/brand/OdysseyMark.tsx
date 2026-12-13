import { useId } from "react";

type OdysseyMarkProps = {
  size?: number;
  className?: string;
  label?: string;
  /** A circular crop intended for compact navigation headers. */
  shape?: "square" | "round";
};

/** Shared application mark. Its vector geometry matches the browser favicon. */
export function OdysseyMark({
  size = 40,
  className,
  label = "Odyssey Tracker",
  shape = "square",
}: OdysseyMarkProps) {
  const prefix = `odyssey-${useId().replace(/:/g, "")}`;
  const id = (name: string) => `${prefix}-${name}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox={shape === "round" ? "96 96 832 832" : "0 0 1024 1024"}
      fill="none"
      role="img"
      aria-label={label}
      className={className}
    >
      <defs>
        <clipPath id={id("round-clip")}>
          <circle cx="512" cy="512" r="416" />
        </clipPath>
        <linearGradient id={id("background")} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#8B5CF6" />
          <stop offset="45%" stopColor="#5B46E8" />
          <stop offset="100%" stopColor="#2E3192" />
        </linearGradient>
        <linearGradient id={id("border")} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.6" />
          <stop offset="50%" stopColor="#6366F1" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#1E1B4B" stopOpacity="0.8" />
        </linearGradient>
        <linearGradient id={id("gold")} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="30%" stopColor="#FACC15" />
          <stop offset="70%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id={id("iridescent")} x1="10%" y1="80%" x2="90%" y2="20%">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="35%" stopColor="#E879F9" />
          <stop offset="65%" stopColor="#BAE6FD" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
        <radialGradient id={id("sphere")} cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="35%" stopColor="#FDE047" />
          <stop offset="75%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#78350F" />
        </radialGradient>
        <linearGradient id={id("note")} x1="20%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id={id("fold")} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#94A3B8" />
          <stop offset="60%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
        <filter id={id("drop-shadow")} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="18" stdDeviation="16" floodColor="#0F172A" floodOpacity="0.45" />
        </filter>
        <filter id={id("ring-shadow")} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#1E1B4B" floodOpacity="0.4" />
        </filter>
      </defs>
      <g clipPath={shape === "round" ? `url(#${id("round-clip")})` : undefined}>
        <rect x="96" y="96" width="832" height="832" rx="195" fill={`url(#${id("background")})`} />
        <rect x="98" y="98" width="828" height="828" rx="193" fill="none" stroke={`url(#${id("border")})`} strokeWidth="4" />
        <g filter={`url(#${id("ring-shadow")})`} fill="none" strokeLinecap="round">
          <path d="M 248 485 A 268 268 0 0 1 776 475" stroke={`url(#${id("gold")})`} strokeWidth="22" />
          <path d="M 272 605 A 268 268 0 0 0 778 515" stroke={`url(#${id("iridescent")})`} strokeWidth="22" />
          <path d="M 262 505 C 340 410, 690 315, 795 385" stroke={`url(#${id("gold")})`} strokeWidth="21" />
        </g>
        <g filter={`url(#${id("drop-shadow")})`}>
          <path d="M 555 375 C 625 365, 675 385, 712 425 L 712 355 C 660 320, 600 320, 555 335 Z" fill={`url(#${id("fold")})`} />
          <path d="M 520 330 C 520 315, 526 302, 542 295 C 605 268, 665 245, 712 205 L 712 425 C 675 375, 620 362, 562 372 L 562 645 C 562 715, 495 765, 425 758 C 365 752, 332 708, 345 655 C 358 602, 425 568, 492 578 C 503 580, 512 583, 520 587 Z" fill={`url(#${id("note")})`} />
          <ellipse cx="425" cy="635" rx="48" ry="26" transform="rotate(-24 425 635)" fill="#FFFFFF" opacity="0.65" />
          <path d="M 532 308 C 595 282, 650 260, 698 224 L 698 295 C 645 315, 588 325, 532 332 Z" fill="#FFFFFF" opacity="0.55" />
        </g>
        <g filter={`url(#${id("ring-shadow")})`} fill="none" strokeLinecap="round">
          <path d="M 795 385 C 865 435, 650 585, 430 655 C 260 708, 175 635, 222 558" stroke={`url(#${id("gold")})`} strokeWidth="23" />
        </g>
        <g filter={`url(#${id("drop-shadow")})`}><circle cx="236" cy="532" r="38" fill={`url(#${id("sphere")})`} /></g>
      </g>
    </svg>
  );
}
