"use client";
import Link from "next/link";
import { LoginForm } from "@/components/LoginForm";
import { Shell } from "@/components/Shell";
import { WaselLockup } from "@/components/WaselLockup";
import { useLoginScreen } from "./useLoginScreen";
import { styles } from "./LoginScreen.styles";

export function LoginScreen() {
  const { user, roleText, labels, handleClick } = useLoginScreen();
  return (
    <Shell>
      <div className={styles.box}>
        <div className={styles.navyWhiteTextHeroRadius}>
          <WaselLockup dark iconClassName={styles.icon14} textClassName={styles.xxxl} />
          <svg viewBox="0 0 320 70" className={styles.fullWidth} style={{ direction: "ltr" }} aria-hidden>
            <path d="M10 55 C 90 10, 170 65, 250 30 S 300 18, 310 22" fill="none" stroke="#b8e62e" strokeWidth="3" strokeDasharray="0.1 9" strokeLinecap="round" />
            <circle cx="10" cy="55" r="6" fill="#ff6b4a" />
            <rect x="228" y="16" width="32" height="24" rx="6" fill="#b8e62e" transform="rotate(-8 244 28)" />
            <circle cx="310" cy="22" r="8" fill="#fff" />
          </svg>
          <p className={styles.fadedWhiteWhiteTextSemibold}>{labels.login}</p>
        </div>
        {user ? (
          <div className={styles.cardGrid}>
            <p className={styles.bold}>{user.name} · {roleText}</p>
            <p className={styles.mutedSmall} dir="ltr">{user.email}</p>
            <Link href="/settings" className={styles.btnNavyFullWidth}>{labels.changePassword}</Link>
            <button className={styles.btnCoralFullWidth}
              onClick={handleClick}>
              {labels.signOut}
            </button>
          </div>
        ) : (
          <div className={styles.card}><LoginForm /></div>
        )}
      </div>
    </Shell>
  );
}
