"use client";
import { useId } from "react";

/**
 * Wasel logo — "Ribbon Route W" (Logo 5, approved 2026-12-25).
 * A lime-to-coral ribbon W with a dashed route centerline ending in a
 * coral location pin, on a navy rounded square. Inline SVG so it stays
 * crisp at any size and mirrors safely in RTL (the mark itself is not
 * flipped; the lockup text follows document direction).
 */
export function RibbonWIcon({ className = "h-11 w-11" }: { className?: string }) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const route = "M78 158 L156 372 L248 196 L330 372 L404 196";
  return (
    <svg viewBox="0 0 512 512" className={`shrink-0 ${className}`} aria-hidden role="img">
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

/** Icon + "Wasel واصل" wordmark. Text uses the app fonts (Inter +
 *  Noto Sans Arabic via next/font), not outlined paths. */
export function WaselLockup({
  dark = false, iconClassName = "h-11 w-11", textClassName = "text-lg",
}: { dark?: boolean; iconClassName?: string; textClassName?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <RibbonWIcon className={iconClassName} />
      <span className={`font-black tracking-tight ${textClassName} ${dark ? "text-white" : ""}`}>
        Wasel <span className="text-coral">واصل</span>
      </span>
    </span>
  );
}
