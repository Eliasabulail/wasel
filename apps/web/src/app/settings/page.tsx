"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Shell } from "@/components/Shell";
import { LockIcon, UserIcon } from "@/components/icons";
import { post } from "@/lib/api";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export default function SettingsPage() {
  const { lang, token, user, clearAuth } = useUi();
  const router = useRouter();
  const qc = useQueryClient();
  const [f, setF] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const change = useMutation({
    mutationFn: () => post("/v1/auth/change-password", token, f),
    onSuccess: () => setF({ currentPassword: "", newPassword: "", confirmPassword: "" }),
  });
  if (!user) return <Shell><div className="card"><p className="font-bold">{t(lang, "login")}</p></div></Shell>;
  return (
    <Shell>
      <div className="mx-auto max-w-md">
        <h1 className="page-title flex items-center gap-2.5">
          <span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-lime2"><UserIcon /></span>
          {t(lang, "settings")}
        </h1>
        <div className="card mb-3">
          <p className="font-black">{user.name}</p>
          <p className="text-sm text-navy/60" dir="ltr">{user.email}</p>
          <p className="mt-1 text-sm text-navy/60">
            {user.role.replaceAll("_", " ")} · {user.tenantName}{user.branch ? ` · ${user.branch}` : ""}
          </p>
        </div>
        <form className="card grid gap-3" onSubmit={(e) => { e.preventDefault(); change.mutate(); }}>
          <h2 className="flex items-center gap-2 font-black">
            <LockIcon className="h-5 w-5 text-navy/50" />{t(lang, "changePassword")}
          </h2>
          <label>
            <span className="label">{t(lang, "currentPassword")}</span>
            <input className="input" dir="ltr" type="password" autoComplete="current-password" required
              value={f.currentPassword} onChange={(e) => set("currentPassword", e.target.value)} />
          </label>
          <label>
            <span className="label">{t(lang, "newPassword")}</span>
            <input className="input" dir="ltr" type="password" autoComplete="new-password" required minLength={8}
              value={f.newPassword} onChange={(e) => set("newPassword", e.target.value)} />
            <span className="mt-1 block text-xs text-navy/50">{t(lang, "passwordHint")}</span>
          </label>
          <label>
            <span className="label">{t(lang, "confirmPassword")}</span>
            <input className="input" dir="ltr" type="password" autoComplete="new-password" required minLength={8}
              value={f.confirmPassword} onChange={(e) => set("confirmPassword", e.target.value)} />
          </label>
          {change.error && (
            <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700" role="alert">
              {(change.error as Error).message}
            </p>
          )}
          {change.isSuccess && <p className="msg-ok !mb-0" role="status">{t(lang, "passwordChanged")}</p>}
          <button className="btn-lime w-full text-base" disabled={change.isPending}>
            {t(lang, "changePassword")}
          </button>
        </form>
        <button className="btn-coral mt-3 w-full"
          onClick={() => { clearAuth(); qc.clear(); router.push("/login"); }}>
          {t(lang, "signOut")}
        </button>
      </div>
    </Shell>
  );
}
