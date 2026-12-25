"use client";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { StatusPill } from "@/components/StatusPill";
import { ArrowIcon, CashIcon, PackageIcon, PhoneIcon, TruckIcon } from "@/components/icons";
import { useBoardScreen } from "./useBoardScreen";
import { styles } from "./BoardScreen.styles";

export function BoardScreen() {
  const { lang, user, canBoard, b, drivers, shipments, status, zone, driverId, search, selected, assignTo, csv, msg, today, pct, needsYou, statusOptions, activeDrivers, barWidths, ringDash, ringOffset, zones, onToggleSelected, labels, format, onSearchChange, onStatusChange, onZoneChange, onDriverIdChange, onAssignToChange, onAssignClick, onCsvChange, onImportCsvClick } = useBoardScreen();
  return (
    <Shell>
      {canBoard && b && (
        <>
          <section className={styles.navyWhiteTextHeroRadius}>
            <div className={styles.spaceBetweenRow}>
              <div className={styles.minWidth0}>
                <p className={styles.fadedWhiteWhiteTextBold}>{today} · {b.branch}</p>
                <h1 className={styles.strongTightTracking}>
                  <span className={styles.box}>{b.delivered}</span> {labels.parcelsLanded}
                </h1>
              </div>
              <div className={styles.noShrinkRelative} role="img" aria-label={`${pct}% ${labels.delivered}`}>
                <svg viewBox="0 0 84 84" className={styles.fullWidthFullHeightRtlFlip} aria-hidden>
                  <circle cx="42" cy="42" r="36" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="9" />
                  <circle cx="42" cy="42" r="36" fill="none" stroke="#b8e62e" strokeWidth="9" strokeLinecap="round"
                    strokeDasharray={ringDash} strokeDashoffset={ringOffset} />
                </svg>
                <span className={styles.centeredRowCenterGrid}>
                  <span><b className={styles.strongLargeBlock}>{pct}%</b>
                  <span className={styles.fadedWhiteWhiteTextBold2}>{labels.doneText}</span></span>
                </span>
              </div>
            </div>
            <div className={styles.row} aria-hidden>
              <div className={styles.limePillShape} style={{ width: `${barWidths.delivered}%` }} />
              <div className={styles.violetPillShape} style={{ width: `${barWidths.onRoad}%` }} />
              <div className={styles.coralPillShape} style={{ width: `${barWidths.waiting}%` }} />
            </div>
            <div className={styles.fadedWhiteWhiteTextSpaceBetween}>
              <span><b className={styles.whiteTextSmallBlock}>{b.delivered}</b>{labels.delivered}</span>
              <span><b className={styles.whiteTextSmallBlock}>{b.onRoad}</b>{labels.onRoad}</span>
              <span><b className={styles.whiteTextSmallBlock}>{b.waiting}</b>{labels.waiting}</span>
            </div>
          </section>

          <h2 className={styles.sectionTitle}>{labels.needsYou}
            {b.needsYou.length > 0 && <span className={styles.coralWhiteTextPillShape}>{b.needsYou.length}</span>}
          </h2>
          <div className={styles.stack}>
            {needsYou.map((n, i) => (
              <div key={i} className={styles.cardRowCenterRow}>
                <span aria-hidden className={`${styles.roundedCenteredRowCenter} ${n.kind === "handover" ? styles.lime : n.kind === "failed" ? styles.amber : styles.coral}`}>
                  {n.kind === "handover" ? <CashIcon /> : n.kind === "failed" ? <PhoneIcon /> : <PackageIcon />}
                </span>
                <span className={styles.flexGrowMinWidth0Row}>
                  <span className={styles.boldTruncateBlock}>{n.title}</span>
                  <span className={styles.mutedSmallTruncate}>{n.detail}</span>
                </span>
                <Link className={`${styles.chip} ${n.kind === "handover" ? styles.lime2 : n.kind === "failed" ? styles.amber2 : styles.navyWhiteText}`}
                  href={n.href}>
                  {n.actionLabel}
                  <ArrowIcon className={styles.icon35} />
                </Link>
              </div>
            ))}
            {b.needsYou.length === 0 && b.conflicts.length === 0 && (
              <div className={styles.cardRowCenterRow}>
                <span aria-hidden className={styles.limeRoundedCentered}><PackageIcon /></span>
                <span className={styles.mutedSemibold}>{labels.allClear}</span>
              </div>
            )}
            {b.conflicts.map((c) => (
              <div key={c.id} className={styles.cardSmallBordered}><b>Sync conflict:</b> {c.detail}</div>
            ))}
          </div>
        </>
      )}

      {canBoard && (
        <Link href="/shipments/new" className={styles.btnCoralFullWidthRow}>{labels.newShipment}</Link>
      )}

      {user && (
        <section id="shipments" className={styles.box2}>
          <h2 className={styles.sectionTitle2}>{labels.shipments} <span className={styles.muted}>({shipments.data?.total ?? 0})</span></h2>
          <div className={styles.gridColsGrid}>
            <input className={styles.input} placeholder={labels.search} value={search} onChange={onSearchChange} />
            <select className={styles.input2} value={status} onChange={onStatusChange}>
              <option value="">{labels.allStatuses}</option>
              {statusOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select className={styles.input2} value={zone} onChange={onZoneChange}>
              <option value="">Zone</option>
              {zones.map((z) => <option key={z}>{z}</option>)}
            </select>
            <select className={styles.input2} value={driverId} onChange={onDriverIdChange}>
              <option value="">{labels.drivers}</option>
              {(drivers.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          {canBoard && selected.length > 0 && (
            <div className={styles.cardRowCenterRow2}>
              <b>{selected.length} selected</b>
              <select className={styles.inputFlexGrowRow} value={assignTo} onChange={onAssignToChange}>
                <option value="">{labels.selectDriver}</option>
                {activeDrivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <button className={styles.btnLime} disabled={!assignTo} onClick={onAssignClick}>{labels.bulkAssign}</button>
            </div>
          )}
          {msg && <p className={styles.msgOk} role="status">{msg}</p>}

          <div className={styles.stack}>
            {(shipments.data?.items ?? []).map((s) => (
              <div key={s.id} className={styles.cardRowCenterRow3}>
                {canBoard && ["created", "assigned", "failed_attempt"].includes(s.status) && (
                  <input type="checkbox" className={styles.accent} checked={selected.includes(s.id)}
                    onChange={(e) => onToggleSelected(s.id, e.target.checked)} />
                )}
                <Link href={`/shipments/${s.id}`} className={styles.flexGrowMinWidth0Row}>
                  <span className={styles.rowCenterRow}>
                    <b>{s.trackingNumber}</b><StatusPill status={s.status} />
                  </span>
                  <span className={styles.mutedSmallTruncate2}>
                    {s.recipientName} · {s.city}{s.area ? `, ${s.area}` : ""} · {s.merchantName}
                    {s.driverName ? ` · ${s.driverName}` : ""}
                  </span>
                </Link>
                <span className={styles.strongEndText}>
                  {format.cod(s.codMinor, s.currency)}
                  <span className={styles.mutedSemiboldTiny}>{labels.fee} {format.money(s.deliveryFeeMinor, s.currency)}</span>
                </span>
              </div>
            ))}
            {shipments.data && shipments.data.items.length === 0 && <p className={styles.cardMuted}>{labels.noShipmentsYet}</p>}
          </div>

          <h3 className={styles.sectionTitle3}><TruckIcon className={styles.muted2} />{labels.drivers}</h3>
          <div className={styles.gridColsGrid2}>
            {drivers.data?.length === 0 && <p className={styles.cardMuted2}>{labels.noData}</p>}
            {(drivers.data ?? []).map((d) => (
              <Link key={d.id} href={`/drivers/${d.id}`} className={styles.cardBlock}>
                <p className={styles.rowCenterRow2}>
                  <span aria-hidden className={styles.navyPillShapeCentered}>{d.name.charAt(0)}</span>
                  <b>{d.name}</b>
                </p>
                <p className={styles.mutedSmall}>{d.activeStops} active · {d.deliveredToday} {labels.delivered}</p>
                <p className={styles.boldSmall}>{labels.cashHeld}: {format.cashHeld(d.cashHeld)}</p>
              </Link>
            ))}
          </div>

          {canBoard && (
            <details className={styles.card}>
              <summary className={styles.strongPointer}>{labels.importCsv}</summary>
              <p className={styles.mutedSmall2}>Header: recipientName,recipientPhone,city,area,landmark,zone,weightKg,codMinor,currency,serviceType</p>
              <textarea className={styles.inputSmallMono} dir="ltr" value={csv} onChange={onCsvChange}
                placeholder={"recipientName,recipientPhone,city,codMinor\nCustomer Name,+970599000000,Ramallah,8500"} />
              <button className={styles.btnNavy} onClick={onImportCsvClick}>{labels.importCsv}</button>
            </details>
          )}
        </section>
      )}
    </Shell>
  );
}
