"use client";
/** Wasel logo — "Ribbon Route W" (Logo 5, approved 2026-12-25). Inline SVG, RTL-safe. */
import { useRibbonWIcon } from "./useRibbonWIcon";
import { styles } from "./RibbonWIcon.styles";
import type { RibbonWIconProps } from "./RibbonWIcon.types";

export function RibbonWIcon({ className = styles.defaultIcon }: RibbonWIconProps) {
  const { gid, route } = useRibbonWIcon();
  return (
    <svg viewBox="0 0 512 512" className={`${styles.noShrink} ${className}`} aria-hidden role="img">
      <defs>
        <linearGradient id={`rib-${gid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#B8E62E" />
          <stop offset="1" stopColor="#FF6B4A" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="118" fill="#141433" />
      <path d={route} fill="none" stroke={`url(#rib-${gid})`} strokeWidth="56"
        strokeLinecap="round" strokeLinejoin="round" />
      <path d={route} fill="none" stroke="#141433" strokeWidth="7"
        strokeDasharray="2 26" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
      <path d="M404 196 L428 140" fill="none" stroke="#FF6B4A" strokeWidth="56" strokeLinecap="round" />
      <circle cx="434" cy="122" r="40" fill="#FF6B4A" />
      <circle cx="434" cy="122" r="17" fill="#FFFFFF" />
    </svg>
  );
}
