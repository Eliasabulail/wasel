"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LoginForm, Shell } from "@/components/Shell";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export default function LoginPage() {
  const { lang, user, clearAuth } = useUi();
  const router = useRouter();
  const qc = useQueryClient();
  return (
    <Shell>
      <div className="mx-auto max-w-md">
        <div className="overflow-hidden rounded-[2rem] bg-navy p-6 text-white shadow-card">
          <p className="flex items-center gap-3">
            <span aria-hidden className="grid h-12 w-12 place-items-center rounded-2xl bg-lime2 text-xl font-black text-navy">و</span>
            <span className="text-3xl font-black tracking-tight">Wasel <span className="text-coral">واصل</span></span>
          </p>
          <svg viewBox="0 0 320 70" className="mt-4 w-full" style={{ direction: "ltr" }} aria-hidden>
            <path d="M10 55 C 90 10, 170 65, 250 30 S 300 18, 310 22" fill="none" stroke="#b8e62e" strokeWidth="3" strokeDasharray="0.1 9" strokeLinecap="round" />
            <circle cx="10" cy="55" r="6" fill="#ff6b4a" />
            <rect x="228" y="16" width="32" height="24" rx="6" fill="#b8e62e" transform="rotate(-8 244 28)" />
            <circle cx="310" cy="22" r="8" fill="#fff" />
          </svg>
          <p className="mt-2 font-semibold text-white/70">{t(lang, "login")}</p>
        </div>
        {user ? (
          <div className="card mt-3 grid gap-3">
            <p className="font-bold">{user.name} · {user.role.replaceAll("_", " ")}</p>
            <p className="text-sm text-navy/60" dir="ltr">{user.email}</p>
            <Link href="/settings" className="btn-navy w-full">{t(lang, "changePassword")}</Link>
            <button className="btn-coral w-full"
              onClick={() => { clearAuth(); qc.clear(); router.refresh(); }}>
              {t(lang, "signOut")}
            </button>
          </div>
        ) : (
          <div className="card mt-3"><LoginForm /></div>
        )}
      </div>
    </Shell>
  );
}
