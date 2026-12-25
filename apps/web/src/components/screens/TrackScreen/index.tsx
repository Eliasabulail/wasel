"use client";
import { RibbonWIcon } from "@/components/RibbonWIcon";
import { CheckIcon, PhoneIcon } from "@/components/icons";
import { useTrackScreen } from "./useTrackScreen";
import { styles } from "./TrackScreen.styles";
import type { TrackScreenProps } from "./TrackScreen.types";

export function TrackScreen({ params }: TrackScreenProps) {
  const { q, d, sent, headline, stepRows, arrivalLine, callHref, codeSuffix, showCodCard, showCodeCard, labels, format, onLangClick, onChangeClick } = useTrackScreen(params);
  return (
    <main className={styles.box}>
      <div className={styles.rowCenterSpaceBetweenRow}>
        <p className={styles.rowCenterRow}>
          <RibbonWIcon className={styles.icon10} />
          <span className={styles.box2}>
            <span className={styles.strongBlockTightTracking}>Wasel <span className={styles.coralText}>واصل</span></span>
            {d && <span className={styles.mutedTinyBlock}>{d.companyName} · {d.city}</span>}
          </span>
        </p>
        <button className={styles.pillWhiteCardShadow} onClick={onLangClick}>{labels.languageToggleLabel}</button>
      </div>
      {q.isLoading && <div className={styles.card}>…</div>}
      {q.error && <div className={styles.card2}>{(q.error as Error).message}</div>}
      {d && (
        <>
          <section className={styles.coralHeroRadiusCardShadow}>
            <p className={styles.strongTinyUppercase}>{d.trackingNumber} · {labels.from} {d.merchantName}</p>
            <h1 className={styles.strongTightTracking}>{headline}</h1>
            <svg viewBox="0 0 320 90" className={styles.fullWidth} style={{ direction: "ltr" }} aria-hidden>
              <path d="M10 70 C 90 20, 170 90, 250 45 S 300 25, 310 30" fill="none" stroke="#141433" strokeWidth="3" strokeDasharray="1 8" strokeLinecap="round" />
              <circle cx="10" cy="70" r="6" fill="#141433" />
              <rect x="228" y="38" width="34" height="26" rx="6" fill="#b8e62e" stroke="#141433" strokeWidth="3" transform="rotate(-8 245 51)" />
              <circle cx="310" cy="30" r="8" fill="#fff" stroke="#141433" strokeWidth="3" />
            </svg>
            <p className={styles.semiboldSmall}>
              {arrivalLine}
            </p>
          </section>

          <section className={styles.card3}>
            <ol>
            {stepRows.map((s) => (
                <li key={s.key} className={styles.rowCenterRowRelative}>
                  {!s.isLast && (
                    <span aria-hidden className={`${styles.absolute} ${s.done ? styles.lime : styles.navy}`} />
                  )}
                  <span aria-hidden className={`${styles.pillShapeCenteredRowCenter} ${s.done ? styles.lime2 : s.active ? styles.coralWhiteText : styles.white}`}>
                    {s.done ? <CheckIcon className={styles.icon35} /> : <span className={styles.pillShape} />}
                  </span>
                  <b className={`${styles.flexGrowRow} ${s.done || s.active ? styles.inheritText : styles.muted}`}>{s.label}</b>
                  <span className={styles.mutedSmall}>
                    {s.timeText}
                  </span>
                </li>
            ))}
            </ol>
          </section>

          {showCodCard ? (
            <section className={styles.navyWhiteTextPanelRadius}>
              <span>
                <b className={styles.block}>{labels.haveReady}</b>
                <span className={styles.fadedWhiteWhiteTextSmall}>{labels.cod}{codeSuffix}{d.deliveryCode && <span dir="ltr" className={styles.fadedWhiteWhiteTextBold}>{d.deliveryCode}</span>}</span>
              </span>
              <b className={styles.strongNowrap}>{format.money(d.codMinor, d.currency)}</b>
            </section>
          ) : showCodeCard ? (
            <section className={styles.cardCenterText}>
              <p className={styles.mutedSmall2}>{labels.deliveryCode}</p>
              <p className={styles.strong} dir="ltr">{d.deliveryCode}</p>
            </section>
          ) : null}
          <div className={styles.gridColsGrid}>
            {d.driverPhone
              ? <a className={styles.btnNavy} href={callHref}><PhoneIcon className={styles.icon4} />{labels.call} {d.driverName}</a>
              : <span className={styles.btnNavyFaded}><PhoneIcon className={styles.icon4} />{labels.call}</span>}
            <button className={styles.btnWhite} onClick={onChangeClick}>
              {labels.changeTime}
            </button>
          </div>
          {sent && <p className={styles.msgOkCenterText} role="status">{labels.changeTimeSent}</p>}
        </>
      )}
    </main>
  );
}
