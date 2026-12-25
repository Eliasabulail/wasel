"use client";
import { RouteMap } from "@/components/RouteMap";
import { Shell } from "@/components/Shell";
import { SignaturePad } from "@/components/SignaturePad";
import { StatusPill } from "@/components/StatusPill";
import { ArrowIcon, NavIcon, PhoneIcon, ScanIcon } from "@/components/icons";
import { useDriverScreen } from "./useDriverScreen";
import { styles } from "./DriverScreen.styles";

export function DriverScreen() {
  const { showDriverGate, list, current, index, sheet, code, collected, scanValue, msg, queue, offline, simulateOffline, stops, stopsSubtitle, queueLabels, routeCurrent, stopPosition, callHref, navigateHref, nextStopText, failReasonOptions, onScanSubmit, onFailReason, onSelectStop, onSignatureChange, labels, format, onOfflineClick, onSyncClick, onOpenFail, onPickedUp, onOutForDelivery, onOpenDeliver, onOpenScan, onScanValueChange, onCodeChange, onPhotoNameChange, onCollectedChange, onConfirmDelivery, onPrevStop, onNextStop } = useDriverScreen();
  if (showDriverGate) {
    return (
      <Shell><div className={styles.card}><p className={styles.bold}>{labels.driverOnly}</p></div></Shell>
    );
  }
  return (
    <Shell>
      <div className={styles.rowCenterRow}>
        <span>
          <h1 className={styles.strongXlTightTracking}>{labels.todayStops}</h1>
          <span className={styles.mutedSmallBlock}>{stopsSubtitle}</span>
        </span>
        <span className={styles.flexGrowRow} />
        <button className={styles.pill} onClick={onOfflineClick}>
          {simulateOffline ? labels.goOnline : labels.goOffline}
        </button>
        {queue.length > 0 && !offline && <button className={styles.btnLime} onClick={onSyncClick}>{labels.syncNow} ({queue.length})</button>}
      </div>
      {msg && <p className={styles.msgOk} role="status">{msg}</p>}
      {queue.length > 0 && (
        <div className={styles.cardSmallBordered}>
          <b>{queue.length} {labels.queued}:</b> {queueLabels}
        </div>
      )}

      {current ? (
        <section className={styles.whiteHeroRadiusCardShadow}>
          <div className={styles.relative}>
            <RouteMap stops={list} current={routeCurrent} />
            <p className={styles.navyWhiteTextPillShape}>
              {labels.stop} {stopPosition} {labels.of} {list.length}
            </p>
            {offline && (
              <span className={styles.coralWhiteTextPillShape}>
                {labels.offline} · {queue.length} {labels.queued}
              </span>
            )}
          </div>
          <div className={styles.box}>
            <div className={styles.spaceBetweenRow}>
              <div>
                <h2 className={styles.strongXxlTightTracking}>{current.recipientName}</h2>
                <p className={styles.muted}>{current.area}, {current.landmark} · {current.city}</p>
                <p className={styles.smallRow}><b>{current.trackingNumber}</b><StatusPill status={current.status} /></p>
              </div>
              {current.codMinor > 0 && <p className={styles.strongXlNowrap}>{format.money(current.codMinor, current.currency)}</p>}
            </div>
            <div className={styles.gridColsGrid}>
              <a className={styles.pillCenterText} href={callHref}><PhoneIcon className={styles.icon4} />{labels.call}</a>
              <a className={styles.pillCenterText} target="_blank" rel="noreferrer"
                href={navigateHref}>
                <NavIcon className={styles.icon4} />{labels.navigate}
              </a>
              <button className={styles.pillCoralBold} onClick={onOpenFail}>{labels.failed}</button>
            </div>

            {current.status === "assigned" && (
              <button className={styles.btnLimeFullWidth} onClick={onPickedUp}>
                {labels.pickedUp} <ArrowIcon />
              </button>
            )}
            {(current.status === "picked_up" || current.status === "at_hub" || current.status === "failed_attempt") && (
              <button className={styles.btnLimeFullWidth} onClick={onOutForDelivery}>
                {labels.onTheWay} <ArrowIcon />
              </button>
            )}
            {current.status === "out_for_delivery" && (
              <button className={styles.btnLimeLargeFullWidth} onClick={onOpenDeliver}>
                <ScanIcon /> {labels.scanDeliver} <ArrowIcon />
              </button>
            )}
            <button className={styles.pillFullWidth} onClick={onOpenScan}><ScanIcon className={styles.icon4} />Scan / enter tracking code</button>

            {sheet === "scan" && (
              <div className={styles.row}>
                <input className={styles.input} dir="ltr" placeholder="TRK-10481" value={scanValue} onChange={onScanValueChange} />
                <button className={styles.btnNavy} onClick={onScanSubmit}>OK</button>
              </div>
            )}
            {sheet === "fail" && (
              <div className={styles.gridColsGrid2}>
                {failReasonOptions.map((r) => (
                  <button key={r.value} className={styles.pillCoral} onClick={() => onFailReason(r.value)}>{r.label}</button>
                ))}
              </div>
            )}
            {sheet === "deliver" && (
              <div className={styles.lavRoundedLgStack}>
                <h3 className={styles.strong}>{labels.proof}</h3>
                <div>
                  <span className={styles.fieldLabel}>{labels.enterCode}</span>
                  <input className={styles.input} dir="ltr" inputMode="numeric" value={code} onChange={onCodeChange} placeholder="4815" />
                </div>
                <div><span className={styles.fieldLabel}>{labels.signature}</span><SignaturePad onChange={onSignatureChange} /></div>
                <div>
                  <span className={styles.fieldLabel}>{labels.photo}</span>
                  <input className={styles.input} type="file" accept="image/*" onChange={onPhotoNameChange} />
                </div>
                {current.codMinor > 0 && (
                  <div>
                    <span className={styles.fieldLabel}>{labels.collected} ({current.currency})</span>
                    <input className={styles.input} dir="ltr" inputMode="decimal" value={collected} onChange={onCollectedChange} />
                  </div>
                )}
                <button className={styles.btnLimeFullWidth2} onClick={onConfirmDelivery}>{labels.confirmDelivery}</button>
              </div>
            )}

            <div className={styles.rowCenterSpaceBetweenSmall}>
              <button className={styles.pillFaded} disabled={index === 0} onClick={onPrevStop}><ArrowIcon className={styles.flipped} />Prev</button>
              <span className={styles.muted}>{nextStopText}</span>
              <button className={styles.pillFaded} disabled={index >= list.length - 1} onClick={onNextStop}>Next<ArrowIcon className={styles.icon35} /></button>
            </div>
            <p className={styles.boldSmallEndText}>
              {labels.cashHeld} {format.cashHeld(stops.data?.cashHeld)}
            </p>
          </div>
        </section>
      ) : <div className={styles.card}>{labels.noData}</div>}

      <div className={styles.stack}>
        {list.map((s, i) => (
          <button key={s.id} onClick={() => onSelectStop(i)} className={`${styles.cardRowCenterFullWidth} ${i === index ? styles.bordered : styles.inheritText}`}>
            <span aria-hidden className={`${styles.pillShapeCenteredRowCenter} ${i === index ? styles.lime : styles.lavMuted}`}>{i + 1}</span>
            <span className={styles.flexGrowRow}><b>{s.recipientName}</b><span className={styles.mutedSmallBlock}>{s.trackingNumber} · {s.city}</span></span>
            <StatusPill status={s.status} />
          </button>
        ))}
      </div>
    </Shell>
  );
}
