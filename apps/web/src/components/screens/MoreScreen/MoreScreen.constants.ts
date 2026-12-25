import type { ReactElement } from "react";
import {
  BellIcon, BuildingIcon, CashIcon, ChartIcon, GearIcon,
  GlobeIcon, StoreIcon, TruckIcon, UsersIcon,
} from "@/components/icons";
import type { MoreIcon } from "@/lib/more-menu";

export const MENU_ICONS: Record<MoreIcon, (p: { className?: string }) => ReactElement> = {
  companies: BuildingIcon, merchants: StoreIcon, staff: UsersIcon,
  drivers: TruckIcon, reports: ChartIcon, notifications: BellIcon,
  cash: CashIcon, merchant: StoreIcon, settings: GearIcon, language: GlobeIcon,
};
