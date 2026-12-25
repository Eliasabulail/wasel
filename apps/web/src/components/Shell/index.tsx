"use client";
import Link from "next/link";
import { LoginForm } from "@/components/LoginForm";
import { RibbonWIcon } from "@/components/RibbonWIcon";
import { useShell } from "./useShell";
import { styles } from "./Shell.styles";
import type { ShellProps } from "./Shell.types";

export function Shell({ children }: ShellProps) {
  const { lang, user, pathname, tabs, avatarInitials, languageToggleLabel, showLoginGate, labels, onLangClick } = useShell();
  return (
    <div className={styles.box}>
      {/* Slim header (Profile Hub): logo + wordmark, language, avatar → More.
          Identity/role lives in the More hub, not duplicated here. */}
      <header className={styles.noPrintRowCenterSpaceBetween}>
        <Link href="/" className={styles.rowCenterRow} aria-label="Wasel واصل">
          <RibbonWIcon className={styles.icon11} />
          <span className={styles.strongLargeTightTracking}>Wasel <span className={styles.coralText}>واصل</span></span>
        </Link>
        <div className={styles.rowCenterRow2}>
          <button className={styles.pillWhiteCardShadow} onClick={onLangClick}>
            {languageToggleLabel}
          </button>
          {user && (
            <Link href="/more" aria-label={`${labels.more} — ${user.name}`}
              className={styles.limePillShapeCentered}>
              {avatarInitials}
            </Link>
          )}
        </div>
      </header>
      {showLoginGate && (
        <div className={styles.cardBordered}>
          <LoginForm />
        </div>
      )}
      {children}
      <nav aria-label="Main" className={styles.noPrintNavyPillShape}>
        {tabs.map(({ href, label, Icon, active }) => (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={`${styles.pillShapeRowCenterCenterContent} ${active ? styles.lime : styles.fadedWhiteWhiteText}`}>
              <Icon className={styles.icon5} />
              {label}
            </Link>
        ))}
      </nav>
    </div>
  );
}
