import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { canManage, useTenants } from "@/components/sections/shared";
import { initials } from "@/lib/models/format";
import { realCompanies } from "@/lib/models/company";
import { useDriverCount } from "@/lib/queries/drivers";
import { useNotifications } from "@/lib/queries/notifications";
import { ROLE_LABEL, t } from "@/lib/i18n";
import { moreSections } from "@/lib/more-menu";
import { useUi } from "@/stores/ui";
import { MENU_ICONS } from "./MoreScreen.constants";
import { menuRow, menuRowBordered, menuTiles } from "./MoreScreen.styles";

export function useMoreScreen() {
  const { lang, setLang, user, clearAuth } = useUi();
  const router = useRouter();
  const qc = useQueryClient();
  const tenants = useTenants();
  const companies = realCompanies(tenants.data);
  const canDrivers = !!user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);
  const drivers = useDriverCount(canDrivers);
  const notifications = useNotifications(!!user);
  const showLoginGate = !user;
  const counts: Record<string, number | undefined> = {
    companies: user && canManage(user.role) ? companies.length : undefined,
    merchants: user && canManage(user.role) ? companies.reduce((a, c) => a + c.merchants.length, 0) : undefined,
    staff: user && canManage(user.role) ? companies.reduce((a, c) => a + c.staff.length, 0) : undefined,
    drivers: canDrivers ? drivers.data?.length : undefined,
    notifications: notifications.data?.length,
  };

  const avatarInitials = user ? initials(user.name) : "";
  const roleLine = user ? `${ROLE_LABEL[user.role]?.[lang] ?? user.role} · ${user.tenantName}` : "";
  const sections = user ? moreSections(user.role).map((section) => ({
    id: section.id,
    titleText: t(lang, section.title),
    items: section.items.map((item, i) => ({
      id: item.id,
      href: item.href,
      isLanguage: item.href === "#language",
      Icon: MENU_ICONS[item.icon],
      tileClass: menuTiles[item.icon],
      labelText: t(lang, item.label),
      subText: t(lang, item.sub),
      count: item.count ? counts[item.count] : undefined,
      rowClass: i > 0 ? menuRowBordered : menuRow,
    })),
  })) : [];
  const onToggleLanguage = () => setLang(lang === "en" ? "ar" : "en");
  const onSignOut = () => { clearAuth(); qc.clear(); router.push("/login"); };
  const labels = {
    more: t(lang, "more"),
    signOut: t(lang, "signOut"),
    login: t(lang, "login"),
  };
  return { showLoginGate, user, sections, avatarInitials, roleLine, onToggleLanguage, onSignOut, labels };
}
