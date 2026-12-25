import type { Role } from "@wasel/shared";
import type { TKey } from "./i18n";

/** Profile Hub (More tab) menu definition — pure, role-filtered, testable.
 *  Every item routes to a working screen; nothing here is decorative. */
export type MoreIcon =
  | "companies" | "merchants" | "staff" | "drivers" | "reports"
  | "notifications" | "cash" | "merchant" | "settings" | "language";

export interface MoreItem {
  id: string;
  href: string;
  label: TKey;
  sub: TKey;
  icon: MoreIcon;
  /** Key into the counts map the hub fills from real API data. */
  count?: "companies" | "merchants" | "staff" | "drivers" | "notifications";
}
export interface MoreSection { id: string; title: TKey; items: MoreItem[] }

const MANAGE: MoreItem[] = [
  { id: "companies", href: "/more/companies", label: "companies", sub: "companiesSub", icon: "companies", count: "companies" },
  { id: "merchants", href: "/more/merchants", label: "merchants", sub: "merchantsSub", icon: "merchants", count: "merchants" },
  { id: "staff", href: "/more/staff", label: "staff", sub: "staffSub", icon: "staff", count: "staff" },
  { id: "drivers", href: "/drivers", label: "drivers", sub: "driversSub", icon: "drivers", count: "drivers" },
];
const MONEY: MoreItem[] = [
  { id: "reports", href: "/more/reports", label: "reports", sub: "reportsSub", icon: "reports" },
  { id: "cash", href: "/cash", label: "cash", sub: "cashSub", icon: "cash" },
  { id: "notifications", href: "/more/notifications", label: "notifications", sub: "notificationsSub", icon: "notifications", count: "notifications" },
];
const SYSTEM: MoreItem[] = [
  { id: "settings", href: "/settings", label: "settings", sub: "settingsSub", icon: "settings" },
  { id: "language", href: "#language", label: "language", sub: "languageSub", icon: "language" },
];
const DRIVERS_ITEM = MANAGE[3] as MoreItem;
const CASH_ITEM = MONEY[1] as MoreItem;
const NOTIFICATIONS_ONLY: MoreItem[] = [MONEY[2] as MoreItem];
const MERCHANT_ITEM: MoreItem = {
  id: "merchant", href: "/merchant", label: "merchant", sub: "merchantSub", icon: "merchant",
};

export function moreSections(role: Role | undefined): MoreSection[] {
  if (!role) return [];
  const system = { id: "system", title: "system" as TKey, items: SYSTEM };
  switch (role) {
    case "platform_admin":
    case "company_owner":
      return [
        { id: "manage", title: "manage", items: MANAGE },
        { id: "money", title: "moneyReports", items: MONEY },
        system,
      ];
    case "dispatcher":
      return [
        { id: "manage", title: "manage", items: [DRIVERS_ITEM] },
        { id: "money", title: "moneyReports", items: MONEY },
        system,
      ];
    case "accountant":
      return [
        { id: "manage", title: "manage", items: [DRIVERS_ITEM] },
        { id: "money", title: "moneyReports", items: MONEY },
        system,
      ];
    case "driver":
      return [
        { id: "money", title: "moneyReports", items: [CASH_ITEM, ...NOTIFICATIONS_ONLY] },
        system,
      ];
    case "merchant":
      return [
        { id: "manage", title: "manage", items: [MERCHANT_ITEM] },
        { id: "money", title: "moneyReports", items: NOTIFICATIONS_ONLY },
        system,
      ];
  }
}
