import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useMoreCompaniesScreen() {
  const lang = useUi((s) => s.lang);
  const labels = {
    companies: t(lang, "companies"),
  };
  return { labels };
}
