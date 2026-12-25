"use client";
import { useReportsSection } from "./useReportsSection";
import { styles } from "./ReportsSection.styles";

export function ReportsSection() {
  const { state, r, failureReasonRows, codAgeingRows, labels, format } = useReportsSection();
  if (state !== "ready" || !r) {
    return (
      <p className={styles.cardMuted2}>{state === "noAccess" ? labels.noData : "…"}</p>
    );
  }
  return (
    <>
      <div className={styles.gridColsGrid}>
        <div className={styles.navyWhiteTextPanelRadius}><p className={styles.strongXxxl}>{format.rate(r.successRate)}</p><p className={styles.fadedWhiteWhiteTextSmall}>{labels.successRate}</p></div>
        <div className={styles.card}><p className={styles.strongXxxl2}>{r.delivered}</p><p className={styles.mutedSmall}>{labels.delivered}</p></div>
        <div className={styles.card}><p className={styles.coralTextStrongXxxl}>{r.failed}</p><p className={styles.mutedSmall}>{labels.failed}</p></div>
      </div>
      <h2 className={styles.sectionTitle}>{labels.failureReasons}</h2>
      <div className={styles.cardStack}>
        {failureReasonRows.map((row) => <p key={row.key} className={styles.spaceBetweenRow}><span>{row.label}</span><b>{row.count}</b></p>)}
        {failureReasonRows.length === 0 && <p className={styles.muted}>{labels.noData}</p>}
      </div>
      <h2 className={styles.sectionTitle}>{labels.drivers}</h2>
      <div className={styles.gridColsGrid2}>
        {r.drivers.length === 0 && <p className={styles.cardMuted}>{labels.noData}</p>}
        {r.drivers.map((d) => <div key={d.id} className={styles.card}><p className={styles.rowCenterRow}><span aria-hidden className={styles.navyPillShapeCentered}>{d.name.charAt(0)}</span><b>{d.name}</b></p>
          <p className={styles.mutedSmall}>{d.deliveredToday} {labels.delivered} · {d.activeStops} active</p>
          <p className={styles.boldSmall}>{labels.cashHeld}: {format.cashHeld(d.cashHeld)}</p></div>)}
      </div>
      <h2 className={styles.sectionTitle}>{labels.codAgeing} ({labels.codAgeingNote})</h2>
      <div className={styles.cardSmallStack}>
        {codAgeingRows.map((a) => <p key={a.trackingNumber} className={styles.spaceBetweenRow2}>
          <span>{a.trackingNumber} · {a.merchantName}</span><b>{format.money(a.codMinor, a.currency)} · {a.days}d</b></p>)}
        {r.codAgeing.length === 0 && <p className={styles.muted}>{labels.noData}</p>}
      </div>
    </>
  );
}
