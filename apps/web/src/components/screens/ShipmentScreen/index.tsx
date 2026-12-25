"use client";
import Link from "next/link";
import { RibbonWIcon } from "@/components/RibbonWIcon";
import { Shell } from "@/components/Shell";
import { StatusPill } from "@/components/StatusPill";
import { useShipmentScreen } from "./useShipmentScreen";
import { styles } from "./ShipmentScreen.styles";
import type { ShipmentScreenProps } from "./ShipmentScreen.types";

export function ShipmentScreen({ params }: ShipmentScreenProps) {
  const { q, s, qr, msg, transitions, canEdit, trackingHref, trackingLabel, codLine, onTransition, onEditChange, labels, statusLabel, format, onSaveEditClick, onPrintLabel } = useShipmentScreen(params);
  return (
    <Shell>
      {q.error && <div className={styles.card}>{(q.error as Error).message}</div>}
      {s && (
        <div className={styles.gridColsGrid}>
          <section className={styles.card2}>
            <div className={styles.rowCenterRow}>
              <h1 className={styles.strongXxlTightTracking}>{s.trackingNumber}</h1><StatusPill status={s.status} />
            </div>
            <dl className={styles.stack}>
              <div><dt className={styles.bold}>{labels.recipient}: </dt><dd className={styles.box}>{s.recipientName} · <span dir="ltr">{s.recipientPhone}</span></dd></div>
              <div><dt className={styles.bold}>{labels.city}: </dt><dd className={styles.box}>{s.city}, {s.area} — {s.landmark}</dd></div>
              <div><dt className={styles.bold}>{labels.merchant}: </dt><dd className={styles.box}>{s.merchantName}{s.externalOrderId ? ` · ${s.externalOrderId}` : ""}</dd></div>
              <div><dt className={styles.bold}>COD: </dt><dd className={styles.box}>{codLine}</dd></div>
              <div><dt className={styles.bold}>{labels.fee}: </dt><dd className={styles.box}>{format.money(s.deliveryFeeMinor, s.currency)} · {s.zone} · {s.serviceType} · {s.weightKg}kg</dd></div>
              <div><dt className={styles.bold}>{labels.drivers}: </dt><dd className={styles.box}>{s.driverName ?? "—"} · {labels.attempts}: {s.attempts}/3</dd></div>
              {s.proofCode && <div><dt className={styles.bold}>{labels.deliveryCode}: </dt><dd className={styles.box} dir="ltr">{s.proofCode}</dd></div>}
              <div><dt className={styles.bold}>Tracking link: </dt>
                <dd className={styles.breakAll}><Link className={styles.underline} href={trackingHref}>{trackingLabel}</Link></dd></div>
            </dl>
            {msg && <p className={styles.msgOk} role="status">{msg}</p>}
            <div className={styles.noPrintRow}>
              {transitions.map((tr) => (
                <button key={tr.to} className={tr.isCancel ? styles.pillCoral : styles.pill} onClick={() => onTransition(tr.to)}>
                  → {tr.label}
                </button>
              ))}
            </div>
            {canEdit && (
              <div className={styles.noPrintGridTopBorder}>
                <input className={styles.input} placeholder={labels.landmark} defaultValue={s.landmark} onChange={(e) => onEditChange("landmark", e.target.value)} />
                <input className={styles.input} placeholder={labels.notes} defaultValue={s.notes} onChange={(e) => onEditChange("notes", e.target.value)} />
                <button className={styles.btnNavy} onClick={onSaveEditClick}>{labels.save}</button>
              </div>
            )}
            <h2 className={styles.sectionTitle}>{labels.history}</h2>
            <ol className={styles.smallStack}>
              {s.events.map((e) => (
                <li key={e.id} className={styles.spaceBetweenRowBottomBorder}>
                  <span><b>{statusLabel(e.to) ?? e.to}</b> · {e.actorName}{e.reason ? ` · ${e.reason}` : ""}</span>
                  <span className={styles.mutedNoShrink}>{format.dateTime(e.createdAt)}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className={styles.cardBorderedCenterText} id="label">
            <p className={styles.rowCenterStrongRow}><RibbonWIcon className={styles.icon7} />Wasel <span className={styles.coralText}>واصل</span> · {s.merchantName}</p>
            <p className={styles.strongXxxl}>{s.trackingNumber}</p>
            {qr && /* eslint-disable-next-line @next/next/no-img-element */ <img src={qr} alt={`QR ${s.trackingNumber}`} className={styles.icon44} />}
            <p className={styles.bold2}>{s.recipientName}</p>
            <p dir="ltr">{s.recipientPhone}</p>
            <p>{s.city} · {s.area} · {s.landmark}</p>
            {s.codMinor > 0 && <p className={styles.navyPillShapeStrong}>
              COD {format.money(s.codMinor, s.currency)}</p>}
            <button className={styles.btnLimeFullWidthBlock} onClick={onPrintLabel}>{labels.printLabel}</button>
          </section>
        </div>
      )}
    </Shell>
  );
}
