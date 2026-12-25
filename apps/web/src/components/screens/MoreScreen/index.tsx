"use client";
/** Profile Hub — the More tab (Direction 1, approved 2026-12-25). */
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { ChevronIcon } from "@/components/icons";
import { useMoreScreen } from "./useMoreScreen";
import { styles } from "./MoreScreen.styles";

export function MoreScreen() {
  const { showLoginGate, user, sections, avatarInitials, roleLine, onToggleLanguage, onSignOut, labels } = useMoreScreen();
  if (showLoginGate) {
    return (
      <Shell><div className={styles.card}><p className={styles.bold}>{labels.login}</p></div></Shell>
    );
  }
  return (
    <Shell>
      <h1 className={styles.pageTitle}>{labels.more}</h1>
      <Link href="/settings" className={styles.navyWhiteTextPanelRadius}>
        <span aria-hidden className={styles.limePillShapeCentered}>
          {avatarInitials}
        </span>
        <span className={styles.flexGrowMinWidth0Row}>
          <span className={styles.strongLargeTruncate}>{user!.name}</span>
          <span className={styles.fadedWhiteWhiteTextSmall}>{roleLine}</span>
        </span>
        <ChevronIcon className={styles.fadedWhiteWhiteText} />
      </Link>

      {sections.map((section) => (
        <section key={section.id}>
          <h2 className={styles.sectionTitleMutedTiny}>{section.titleText}</h2>
          <div className={styles.cardClipped}>
            {section.items.map((item) => {
              const Icon = item.Icon;
              const inner = (
                <>
                  <span aria-hidden className={`${styles.roundedCenteredRowCenter} ${item.tileClass}`}>
                    <Icon className={styles.icon5} />
                  </span>
                  <span className={styles.flexGrowMinWidth0Row}>
                    <span className={styles.strongBlock}>{item.labelText}</span>
                    <span className={styles.mutedSmallTruncate}>{item.subText}</span>
                  </span>
                  {item.count !== undefined && (
                    <span className={styles.lavPillShapeStrong}>{item.count}</span>
                  )}
                  <ChevronIcon className={styles.muted} />
                </>
              );
              return item.isLanguage ? (
                <button key={item.id} type="button" className={item.rowClass} onClick={onToggleLanguage}>{inner}</button>
              ) : (
                <Link key={item.id} href={item.href} className={item.rowClass}>{inner}</Link>
              );
            })}
          </div>
        </section>
      ))}

      <button type="button"
        className={styles.coralPillShapeRowCenter}
        onClick={onSignOut}>
        {labels.signOut}
      </button>
    </Shell>
  );
}
