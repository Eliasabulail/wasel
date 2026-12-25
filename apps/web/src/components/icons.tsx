/* Inline SVG icon set (Concept 1) — stroke icons, no emoji, no new deps. */
type IconProps = { className?: string };
const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  viewBox: "0 0 24 24",
  "aria-hidden": true,
} as const;

export const BoardIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></svg>
);
export const TruckIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><path d="M2 6a1 1 0 0 1 1-1h11v11H3a1 1 0 0 1-1-1Z" /><path d="M14 9h4l3.5 3.5V16h-7.5" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /><path d="M8.3 17.5h6.9" /></svg>
);
export const CashIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><rect x="2" y="6" width="20" height="12" rx="2.5" /><circle cx="12" cy="12" r="3" /><path d="M5.5 9.5h.01M18.5 14.5h.01" /></svg>
);
export const MoreIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" /></svg>
);
export const PackageIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" /><path d="M3 7l9 4.5L21 7M12 11.5V21" /></svg>
);
export const PhoneIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><path d="M5 3h4l1.5 5L8 10a13 13 0 0 0 6 6l2-2.5 5 1.5v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2Z" /></svg>
);
export const NavIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><path d="M12 21s-6.5-5.4-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21Z" /><circle cx="12" cy="10.5" r="2.4" /></svg>
);
export const CheckIcon = ({ className = "h-4 w-4" }: IconProps) => (
  <svg {...base} strokeWidth={3} className={`shrink-0 ${className}`}><path d="m4.5 12.5 5 5 10-11" /></svg>
);
export const ArrowIcon = ({ className = "h-4 w-4" }: IconProps) => (
  <svg {...base} strokeWidth={2.5} className={`shrink-0 ${className} rtl:-scale-x-100`}><path d="M4 12h15M13 5l7 7-7 7" /></svg>
);
export const ScanIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><path d="M7 12h10" /></svg>
);
export const AlertIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><path d="M12 3 22 20H2Z" /><path d="M12 9.5V14M12 17.2h.01" /></svg>
);
export const StoreIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><path d="M4 10v10h16V10M3 6.5 5 3h14l2 3.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z" /><path d="M9.5 20v-5h5v5" /></svg>
);
export const ChartIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></svg>
);
export const LockIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 15v2" /></svg>
);
export const UserIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg {...base} className={`shrink-0 ${className}`}><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></svg>
);
