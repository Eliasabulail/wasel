/* Inline SVG icon set (Concept 1) — stroke icons, no emoji, no new deps.
 * Kept as one module inside its folder: splitting 20 glyphs into 20 folders
 * would be pure churn. Zero logic — no hook file. */
import { iconClass, rtlIconClass, styles } from "./icons.styles";
import type { IconProps } from "./icons.types";

const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  viewBox: "0 0 24 24",
  "aria-hidden": true,
} as const;

export const BoardIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></svg>
);
export const TruckIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><path d="M2 6a1 1 0 0 1 1-1h11v11H3a1 1 0 0 1-1-1Z" /><path d="M14 9h4l3.5 3.5V16h-7.5" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /><path d="M8.3 17.5h6.9" /></svg>
);
export const CashIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><rect x="2" y="6" width="20" height="12" rx="2.5" /><circle cx="12" cy="12" r="3" /><path d="M5.5 9.5h.01M18.5 14.5h.01" /></svg>
);
export const MoreIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" /></svg>
);
export const PackageIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" /><path d="M3 7l9 4.5L21 7M12 11.5V21" /></svg>
);
export const PhoneIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><path d="M5 3h4l1.5 5L8 10a13 13 0 0 0 6 6l2-2.5 5 1.5v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2Z" /></svg>
);
export const NavIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><path d="M12 21s-6.5-5.4-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21Z" /><circle cx="12" cy="10.5" r="2.4" /></svg>
);
export const CheckIcon = ({ className = styles.smallIcon }: IconProps) => (
  <svg {...base} strokeWidth={3} className={iconClass(className)}><path d="m4.5 12.5 5 5 10-11" /></svg>
);
export const ArrowIcon = ({ className = styles.smallIcon }: IconProps) => (
  <svg {...base} strokeWidth={2.5} className={rtlIconClass(className)}><path d="M4 12h15M13 5l7 7-7 7" /></svg>
);
export const ScanIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><path d="M7 12h10" /></svg>
);
export const AlertIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><path d="M12 3 22 20H2Z" /><path d="M12 9.5V14M12 17.2h.01" /></svg>
);
export const StoreIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><path d="M4 10v10h16V10M3 6.5 5 3h14l2 3.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z" /><path d="M9.5 20v-5h5v5" /></svg>
);
export const ChartIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></svg>
);
export const LockIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 15v2" /></svg>
);
export const UserIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></svg>
);
export const BuildingIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h3a1 1 0 0 1 1 1v11M2.5 21h19" /><path d="M7.5 7h.01M11 7h.01M7.5 11h.01M11 11h.01M7.5 15h.01M11 15h.01" /></svg>
);
export const UsersIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><circle cx="9" cy="8.5" r="3.2" /><path d="M3 20a6 6 0 0 1 12 0M16 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.6A6 6 0 0 1 21 20" /></svg>
);
export const BellIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15Z" /><path d="M10 21a2.2 2.2 0 0 0 4 0" /></svg>
);
export const GearIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" /></svg>
);
export const GlobeIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} className={iconClass(className)}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>
);
export const ChevronIcon = ({ className = styles.defaultIcon }: IconProps) => (
  <svg {...base} strokeWidth={2.5} className={rtlIconClass(className)}><path d="m9 5 7 7-7 7" /></svg>
);
