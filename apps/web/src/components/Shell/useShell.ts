import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { initials } from "@/lib/models/format";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { BoardIcon, CashIcon, MoreIcon, StoreIcon, TruckIcon } from "@/components/icons";

export function useShell() {
  const { lang, setLang, user } = useUi();
  const pathname = usePathname();
  // Bottom nav per role. The Driver tab is the driver's own stops screen
  // and is shown ONLY to the driver role; staff manage drivers via /drivers.
  const role = user?.role;
  const tabDefs = role === "driver"
    ? [
        { href: "/driver", label: t(lang, "driverView"), Icon: TruckIcon },
        { href: "/cash", label: t(lang, "cash"), Icon: CashIcon },
        { href: "/more", label: t(lang, "more"), Icon: MoreIcon },
      ]
    : role === "merchant"
      ? [
          { href: "/merchant", label: t(lang, "merchant"), Icon: StoreIcon },
          { href: "/", label: t(lang, "shipments"), Icon: BoardIcon },
          { href: "/more", label: t(lang, "more"), Icon: MoreIcon },
        ]
      : role
        ? [
            { href: "/", label: t(lang, "board"), Icon: BoardIcon },
            { href: "/drivers", label: t(lang, "drivers"), Icon: TruckIcon },
            { href: "/cash", label: t(lang, "cash"), Icon: CashIcon },
            { href: "/more", label: t(lang, "more"), Icon: MoreIcon },
          ]
        : [
            { href: "/", label: t(lang, "board"), Icon: BoardIcon },
            { href: "/cash", label: t(lang, "cash"), Icon: CashIcon },
            { href: "/more", label: t(lang, "more"), Icon: MoreIcon },
          ];
  const tabs = tabDefs.map((tab) => ({
    ...tab,
    active: tab.href === "/" ? pathname === "/"
      : tab.href === "/more"
        ? pathname === "/more" || pathname.startsWith("/more/")
          || pathname === "/settings" || pathname.startsWith("/reports")
        : pathname === tab.href || pathname.startsWith(tab.href + "/"),
  }));
  const avatarInitials = user ? initials(user.name) : "";
  const languageToggleLabel = lang === "en" ? "العربية" : "English";
  const showLoginGate = !user && pathname !== "/login";
  const labels = {
    more: t(lang, "more"),
  };
  const onLangClick = () => setLang(lang === "en" ? "ar" : "en");
  return { lang, user, pathname, tabs, avatarInitials, languageToggleLabel, showLoginGate, labels, onLangClick };
}
