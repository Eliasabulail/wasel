import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useLoginScreen() {
  const { lang, user, clearAuth } = useUi();
  const router = useRouter();
  const qc = useQueryClient();
  const roleText = user ? user.role.replaceAll("_", " ") : "";
  const labels = {
    login: t(lang, "login"),
    changePassword: t(lang, "changePassword"),
    signOut: t(lang, "signOut"),
  };
  const handleClick = () => { clearAuth(); qc.clear(); router.refresh(); };
  return { user, roleText, labels, handleClick };
}
