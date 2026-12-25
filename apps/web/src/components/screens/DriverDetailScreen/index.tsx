"use client";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { StatusPill } from "@/components/StatusPill";
import { ArrowIcon, CashIcon, ChartIcon, PackageIcon, PhoneIcon, TruckIcon } from "@/components/icons";
import { useDriverDetailScreen } from "./useDriverDetailScreen";
import { styles } from "./DriverDetailScreen.styles";
import type { DriverDetailScreenProps } from "./DriverDetailScreen.types";

export function DriverDetailScreen({ params }: DriverDetailScreenProps) {
  const { d, detail, msg, showEdit, edit, newPassword, selected, received, canManage, canApprove, assign, unassign, approve, resetPw, toggleActive, saveEdit, heroStats, performanceStats, failureReasonRows, metaLine, lastActivityText, callHref, onToggleSelected, onUnassignStop, onApproveHandover, onReceivedChange, labels, statusLabel, format, onShowEditClick, onSubmit, onEditNameChange, onEditEmailChange, onEditPhoneChange, onEditZoneChange, onEditVehicleChange, onEditPlateChange, onAssignClick, onNewPasswordChange, onResetPwClick, onToggleActiveClick } = useDriverDetailScreen(params);
  return (
    <Shell>
      <Link href="/drivers" className={styles.pillWhiteCardShadow}>
        <span className={styles.blockFlipped}><ArrowIcon /></span>{labels.backToDrivers}
      </Link>
      {msg && <p className={styles.msgOk} role="status">{msg}</p>}
      {detail.isError && <p className={styles.cardSemibold} role="alert">{(detail.error as Error).message}</p>}
      {d && (
        <>
          <section className={styles.navyWhiteTextHeroRadius}>
            <div className={styles.row}>
              <span aria-hidden className={styles.limePillShapeCentered}>
                {format.initials(d.name)}
              </span>
              <div className={styles.flexGrowMinWidth0Row}>
                <h1 className={styles.rowCenterStrongXxl}>
                  {d.name}
                  <span className={`${styles.pillShapeBoldTiny} ${d.active ? styles.lime : styles.whiteFadedWhiteWhiteText}`}>
                    {d.active ? labels.active : labels.inactive}
                  </span>
                </h1>
                <p className={styles.fadedWhiteWhiteTextSmall}>
                  {metaLine}
                </p>
                <p className={styles.fadedWhiteWhiteTextSmall} dir="ltr">{d.phone} · {d.email}</p>
                <p className={styles.fadedWhiteWhiteTextTiny}>
                  {labels.lastActivity}: {lastActivityText}
                </p>
              </div>
            </div>
            <div className={styles.gridColsGridCenterText}>
              {heroStats.map(([v, label]) => (
                <div key={label} className={styles.whiteRounded}>
                  <p className={styles.strongTruncate}>{v}</p>
                  <p className={styles.fadedWhiteWhiteTextSemibold}>{label}</p>
                </div>
              ))}
            </div>
            <div className={styles.row2}>
              {d.phone && (
                <a href={callHref} className={styles.btnLimeFlexGrowRow}>
                  <PhoneIcon className={styles.icon5} />{labels.callDriver}
                </a>
              )}
              {canManage && (
                <button className={styles.btnWhiteFlexGrowRow} onClick={onShowEditClick}>
                  {labels.editDriver}
                </button>
              )}
            </div>
          </section>

          {canManage && showEdit && (
            <form className={styles.cardGridColsGrid}
              onSubmit={onSubmit}>
              <h2 className={styles.strong}>{labels.editDriver}</h2>
              <input className={styles.input} placeholder={labels.driverName} required value={edit.name}
                onChange={onEditNameChange} />
              <input className={styles.input} dir="ltr" type="email" placeholder={labels.driverEmail} required value={edit.email}
                onChange={onEditEmailChange} />
              <input className={styles.input} dir="ltr" type="tel" placeholder={labels.phone} required value={edit.phone}
                onChange={onEditPhoneChange} />
              <input className={styles.input} placeholder={labels.zone} value={edit.zone}
                onChange={onEditZoneChange} />
              <input className={styles.input} placeholder={labels.vehicle} value={edit.vehicle}
                onChange={onEditVehicleChange} />
              <input className={styles.input} placeholder={labels.plate} value={edit.plate}
                onChange={onEditPlateChange} />
              <button className={styles.btnLime} disabled={saveEdit.isPending}>{labels.saveChanges}</button>
            </form>
          )}

          <h2 className={styles.sectionTitle}><TruckIcon className={styles.muted} />{labels.todayStops} ({d.stops.length})</h2>
          <div className={styles.stack}>
            {d.stops.length === 0 && <p className={styles.cardMuted}>{labels.noData}</p>}
            {d.stops.map((s, i) => (
              <div key={s.id} className={styles.cardRowCenterRow}>
                <span aria-hidden className={styles.lavPillShapeCentered}>{i + 1}</span>
                <Link href={`/shipments/${s.id}`} className={styles.flexGrowMinWidth0Row}>
                  <span className={styles.rowCenterRow}>
                    <b>{s.trackingNumber}</b><StatusPill status={s.status} />
                  </span>
                  <span className={styles.mutedSmallTruncate}>
                    {s.recipientName} · {s.city}{s.area ? `, ${s.area}` : ""} · {s.merchantName}
                  </span>
                </Link>
                <b className={styles.noShrink}>{format.cod(s.codMinor, s.currency)}</b>
                {canManage && ["assigned", "failed_attempt"].includes(s.status) && (
                  <button className={styles.chipCoralNoShrink}
                    disabled={unassign.isPending} onClick={() => onUnassignStop(s.id)}>
                    {labels.removeStop}
                  </button>
                )}
              </div>
            ))}
          </div>

          {canManage && (
            <>
              <h2 className={styles.sectionTitle}><PackageIcon className={styles.muted} />{labels.assignShipments} · {labels.unassignedPool} ({d.unassigned.length})</h2>
              {!d.active && <p className={styles.cardCoralTextSemibold}>{labels.deactivateNote}</p>}
              <div className={styles.stack}>
                {d.unassigned.length === 0 && <p className={styles.cardMuted}>{labels.noData}</p>}
                {d.unassigned.map((s) => (
                  <label key={s.id} className={styles.cardRowCenterRow2}>
                    <input type="checkbox" className={styles.noShrinkAccent} disabled={!d.active}
                      checked={selected.includes(s.id)}
                      onChange={(e) => onToggleSelected(s.id, e.target.checked)} />
                    <span className={styles.flexGrowMinWidth0Row}>
                      <b>{s.trackingNumber}</b>{" "}
                      <span className={styles.mutedSmall}>{s.recipientName} · {s.city} · {s.zone}</span>
                    </span>
                    <b className={styles.noShrink}>{format.cod(s.codMinor, s.currency)}</b>
                  </label>
                ))}
              </div>
              {selected.length > 0 && (
                <button className={styles.btnLimeFullWidth} disabled={assign.isPending || !d.active}
                  onClick={onAssignClick}>
                  {labels.assignSelectedTo} ({selected.length}) → {d.name}
                </button>
              )}
            </>
          )}

          <h2 className={styles.sectionTitle}><ChartIcon className={styles.muted} />{labels.performance}</h2>
          <div className={styles.cardGridColsGrid2}>
            {performanceStats.map(([v, label]) => (
              <div key={label} className={styles.lavRounded}>
                <p className={styles.strongXxl}>{v}</p>
                <p className={styles.mutedSemiboldTiny}>{label}</p>
              </div>
            ))}
            {failureReasonRows.length > 0 && (
              <div className={styles.smallStackStartText}>
                <p className={styles.strong2}>{labels.failureReasons}</p>
                {failureReasonRows.map((row) => (<p key={row.key} className={styles.spaceBetweenRow}><span>{row.label}</span><b>{row.count}</b></p>))}
              </div>
            )}
          </div>

          <h2 className={styles.sectionTitle}><CashIcon className={styles.muted} />{labels.cash} · {labels.handoversLabel}</h2>
          <div className={styles.cardRowCenterSpaceBetween}>
            <span className={styles.semibold}>{labels.cashHeld}</span>
            <b className={styles.large}>{format.cashHeld(d.cashHeld)}</b>
          </div>
          <div className={styles.stack}>
            {d.handovers.length === 0 && <p className={styles.cardMuted}>{labels.noData}</p>}
            {d.handovers.map((h) => (
              <div key={h.id} className={styles.card}>
                <p className={styles.rowCenterRow}>
                  <b className={styles.flexGrowRow}>{h.date}</b>
                  <span className={`${styles.pillShapeBoldTiny2} ${h.status === "approved" ? styles.lime2 : h.status === "pending" ? styles.amber : styles.red}`}>
                    {h.status === "pending" ? labels.pending : h.status === "approved" ? labels.approved : h.status}
                  </span>
                </p>
                <p className={styles.mutedSmall2}>
                  {labels.expected}: <b>{format.money(h.expectedMinor, h.currency)}</b>
                  {h.receivedMinor !== undefined && <> · {labels.received}: <b>{format.money(h.receivedMinor, h.currency)}</b>
                    {h.approverName ? ` · ${h.approverName}` : ""}</>}
                </p>
                {h.status === "pending" && canApprove && (
                  <div className={styles.row3}>
                    <input className={styles.input} dir="ltr" inputMode="decimal"
                      placeholder={format.minorInput(h.expectedMinor, h.currency)}
                      value={received[h.id] ?? ""}
                      onChange={(e) => onReceivedChange(h.id, e.target.value)} />
                    <button className={styles.btnLimeNoShrink} disabled={approve.isPending}
                      onClick={() => onApproveHandover(h)}>{labels.approve}</button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <h2 className={styles.sectionTitle}><PackageIcon className={styles.muted} />{labels.historyLabel}</h2>
          <div className={styles.stack}>
            {d.history.length === 0 && <p className={styles.cardMuted}>{labels.noData}</p>}
            {d.history.map((s) => (
              <Link key={s.id} href={`/shipments/${s.id}`} className={styles.cardRowCenterRow}>
                <span className={styles.flexGrowMinWidth0Row}>
                  <b>{s.trackingNumber}</b>{" "}
                  <span className={styles.mutedSmall}>
                    {statusLabel(s.status) ?? s.status} · {s.recipientName} · {s.city}
                  </span>
                </span>
                <span className={styles.mutedTinyNoShrink}>
                  {format.date(s.updatedAt)}
                </span>
              </Link>
            ))}
          </div>

          {canManage && (
            <section className={styles.cardStack}>
              <div>
                <h2 className={styles.strong2}>{labels.resetPassword}</h2>
                <p className={styles.mutedSmall}>{labels.resetPasswordNote}</p>
                <div className={styles.row3}>
                  <input className={styles.input} dir="ltr" type="password" autoComplete="new-password"
                    placeholder={labels.newPassword} minLength={8} value={newPassword}
                    onChange={onNewPasswordChange} />
                  <button className={styles.btnNavyNoShrink} disabled={resetPw.isPending || newPassword.length < 8}
                    onClick={onResetPwClick}>{labels.resetPassword}</button>
                </div>
              </div>
              <div className={styles.topBorder}>
                <p className={styles.mutedSmall}>{labels.deactivateNote}</p>
                <button className={d.active ? styles.btnCoralFullWidth : styles.btnLimeFullWidth2}
                  disabled={toggleActive.isPending} onClick={onToggleActiveClick}>
                  {d.active ? labels.deactivate : labels.activate} · {d.name}
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </Shell>
  );
}
