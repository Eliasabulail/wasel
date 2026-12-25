import { cashHeldText, moneyText, rateText } from "@/lib/models/format";
import { useReports } from "@/lib/queries/reports";
import { canReport } from "../shared";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useReportsSection() {
  const { lang, user } = useUi();
  const reports = useReports(canReport(user?.role));
  const r = reports.data;
  const state = !canReport(user?.role) ? "noAccess" : !r ? "loading" : "ready";
  const failureReasonRows = r ? Object.entries(r.failureReasons).map(([key, count]) => ({ key, label: key.replaceAll("_", " "), count })) : [];
  const codAgeingRows = r ? r.codAgeing.slice(0, 12) : [];
  const labels = {
    successRate: t(lang, "successRate"),
    delivered: t(lang, "delivered"),
    failed: t(lang, "failed"),
    failureReasons: t(lang, "failureReasons"),
    noData: t(lang, "noData"),
    drivers: t(lang, "drivers"),
    cashHeld: t(lang, "cashHeld"),
    codAgeing: t(lang, "codAgeing"),
    codAgeingNote: t(lang, "codAgeingNote"),
  };
  const format = {
    money: (minor: Parameters<typeof moneyText>[0], currency: Parameters<typeof moneyText>[1]) => moneyText(minor, currency, lang),
    cashHeld: (cash: Parameters<typeof cashHeldText>[0]) => cashHeldText(cash, lang),
    rate: (rate?: number | null) => rateText(rate),
  };
  return { state, r, failureReasonRows, codAgeingRows, labels, format };
}
