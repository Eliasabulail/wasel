"use client";
import { Shell } from "@/components/Shell";
import { CashIcon } from "@/components/icons";
import { useCashScreen } from "./useCashScreen";
import { styles } from "./CashScreen.styles";

export function CashScreen() {
  const { handovers, settlements, drivers, merchants, merchantId, received, msg, canApprove, onApproveHandover, onReceivedChange, onCreateHandover, labels, format, onMerchantIdChange, onSettleClick } = useCashScreen();
  return (
    <Shell>
      <h1 className={styles.pageTitleRowCenterRow}><span aria-hidden className={styles.navyRoundedCentered}><CashIcon /></span>{labels.cash}</h1>
      {msg && <p className={styles.msgOk} role="status">{msg}</p>}
      <h2 className={styles.sectionTitle}>{labels.handovers}</h2>
      <div className={styles.stack}>
        {(handovers.data ?? []).map((h) => (
          <div key={h.id} className={styles.card}>
            <div className={styles.rowCenterRow}>
              <b className={styles.flexGrowRow}>{h.driverName} · {h.date}</b>
              <span className={`${styles.pillShapeBoldTiny} ${h.status === "approved" ? styles.lime : h.status === "pending" ? styles.amber : styles.red}`}>{h.status}</span>
            </div>
            <p className={styles.mutedSmall}>
              {labels.expected}: <b>{format.money(h.expectedMinor, h.currency)}</b>
              {h.receivedMinor !== undefined && <> · {labels.received}: <b>{format.money(h.receivedMinor, h.currency)}</b>
                · diff <b className={h.differenceMinor ? styles.coralText : styles.inheritText}>{format.money(h.differenceMinor ?? 0, h.currency)}</b>
                {h.approverName ? ` · ${h.approverName}` : ""}</>}
            </p>
            {h.status === "pending" && canApprove && (
              <div className={styles.row}>
                <input className={styles.input} dir="ltr" inputMode="decimal" placeholder={format.minorInput(h.expectedMinor, h.currency)}
                  value={received[h.id] ?? ""} onChange={(e) => onReceivedChange(h.id, e.target.value)} />
                <button className={styles.btnLimeNoShrink} onClick={() => onApproveHandover(h)}>{labels.approve}</button>
              </div>
            )}
          </div>
        ))}
        {handovers.data?.length === 0 && <p className={styles.cardMuted}>{labels.noData}</p>}
      </div>

      <h2 className={styles.sectionTitle2}>{labels.drivers} · {labels.cashHeld}</h2>
      <div className={styles.gridColsGrid}>
        {(drivers.data ?? []).map((d) => (
          <div key={d.id} className={styles.card}>
            <p className={styles.rowCenterRow2}>
              <span aria-hidden className={styles.navyPillShapeCentered}>{d.name.charAt(0)}</span>
              <b>{d.name}</b>
            </p>
            <p className={styles.strongLarge}>{format.cashHeld(d.cashHeld)}</p>
            <button className={styles.pill} onClick={() => onCreateHandover(d.id)}>End-of-day handover</button>
          </div>
        ))}
      </div>

      <h2 className={styles.sectionTitle2}>{labels.settlements} (COD − {labels.fee})</h2>
      {canApprove && (
        <div className={styles.cardRow}>
          <select className={styles.inputFlexGrowRow} value={merchantId} onChange={onMerchantIdChange}>
            <option value="">{labels.merchant}…</option>
            {(merchants.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <button className={styles.btnNavy} disabled={!merchantId} onClick={onSettleClick}>{labels.generate} ILS</button>
        </div>
      )}
      <div className={styles.stack}>
        {(settlements.data ?? []).map((s) => (
          <div key={s.id} className={styles.card}>
            <b>{s.merchantName}</b> · {format.plainDate(s.createdAt)} · {s.shipmentIds.length} shipments · {s.status}
            <p className={styles.small}>COD {format.money(s.codMinor, s.currency)} − {labels.fee} {format.money(s.feesMinor, s.currency)}
              = <b className={styles.large}>{format.money(s.netMinor, s.currency)}</b></p>
          </div>
        ))}
        {settlements.data?.length === 0 && <p className={styles.cardMuted}>{labels.noData}</p>}
      </div>
    </Shell>
  );
}
