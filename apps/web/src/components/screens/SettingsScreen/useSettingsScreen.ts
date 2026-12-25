import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useChangePasswordMutation } from "@/lib/queries/auth";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useSettingsScreen() {
  const { lang, user, clearAuth } = useUi();
  const router = useRouter();
  const qc = useQueryClient();
  const [f, setF] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const change = useChangePasswordMutation({
    onSuccess: () => setF({ currentPassword: "", newPassword: "", confirmPassword: "" }),
  });
  const showLoginGate = !user;
  const roleLine = user ? `${user.role.replaceAll("_", " ")} · ${user.tenantName}${user.branch ? ` · ${user.branch}` : ""}` : "";
  const labels = {
    settings: t(lang, "settings"),
    changePassword: t(lang, "changePassword"),
    currentPassword: t(lang, "currentPassword"),
    newPassword: t(lang, "newPassword"),
    passwordHint: t(lang, "passwordHint"),
    confirmPassword: t(lang, "confirmPassword"),
    passwordChanged: t(lang, "passwordChanged"),
    signOut: t(lang, "signOut"),
    login: t(lang, "login"),
  };
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); change.mutate(f); };
  const onCurrentPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => set("currentPassword", e.target.value);
  const onNewPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => set("newPassword", e.target.value);
  const onConfirmPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => set("confirmPassword", e.target.value);
  const handleClick = () => { clearAuth(); qc.clear(); router.push("/login"); };
  return { showLoginGate, user, f, change, roleLine, labels, onSubmit, onCurrentPasswordChange, onNewPasswordChange, onConfirmPasswordChange, handleClick };
}
