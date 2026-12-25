"use client";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { PhoneIcon, TruckIcon } from "@/components/icons";
import { useDriversScreen } from "./useDriversScreen";
import { styles } from "./DriversScreen.styles";

export function DriversScreen() {
  const { user, canManage, drivers, companies, zones, rows, search, status, zone, tenantId, showForm, msg, form, create, driverMeta, callHref, labels, format, onShowFormClick, onSubmit, onFormTenantIdChange, onFormNameChange, onFormEmailChange, onFormPhoneChange, onFormPasswordChange, onFormZoneChange, onFormVehicleChange, onFormPlateChange, onSearchChange, onStatusChange, onTenantIdChange, onZoneChange, onShowFormClick2 } = useDriversScreen();
  return (
    <Shell>
      <div className={styles.rowCenterRow}>
        <h1 className={styles.pageTitleRowCenterFlexGrow}>
          <span aria-hidden className={styles.navyRoundedCentered}><TruckIcon /></span>
          {labels.drivers}
        </h1>
        {canManage && (
          <button className={styles.btnCoral} onClick={onShowFormClick}>
            + {labels.addDriver}
          </button>
        )}
      </div>
      {user?.role === "accountant" && <p className={styles.cardSmall}>{labels.readOnlyNote}</p>}
      {msg && <p className={styles.msgOk} role="status">{msg}</p>}

      {canManage && showForm && (
        <form className={styles.cardGridColsGrid}
          onSubmit={onSubmit}>
          <h2 className={styles.strong}>{labels.createDriver}</h2>
          {user?.role === "platform_admin" && (
            companies.length ? (
              <select className={styles.input} required value={form.tenantId}
                onChange={onFormTenantIdChange}>
                <option value="">{labels.company}…</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            ) : <p className={styles.coralTextSemiboldSmall}>{labels.selectCompanyFirst}</p>
          )}
          <input className={styles.input2} placeholder={labels.driverName} required value={form.name}
            onChange={onFormNameChange} />
          <input className={styles.input2} dir="ltr" type="email" placeholder={labels.driverEmail} required value={form.email}
            onChange={onFormEmailChange} />
          <input className={styles.input2} dir="ltr" type="tel" placeholder={labels.phone} required value={form.phone}
            onChange={onFormPhoneChange} />
          <input className={styles.input2} dir="ltr" type="password" autoComplete="new-password"
            placeholder={labels.initialPassword} required minLength={8} value={form.password}
            onChange={onFormPasswordChange} />
          <input className={styles.input2} placeholder={labels.zone} value={form.zone}
            onChange={onFormZoneChange} />
          <input className={styles.input2} placeholder={labels.vehicle} value={form.vehicle}
            onChange={onFormVehicleChange} />
          <input className={styles.input2} placeholder={labels.plate} value={form.plate}
            onChange={onFormPlateChange} />
          <button className={styles.btnLime} disabled={create.isPending}>{labels.createDriver}</button>
        </form>
      )}

      <div className={styles.gridColsGrid}>
        <input className={styles.input} placeholder={labels.searchDrivers} value={search}
          onChange={onSearchChange} />
        <select className={styles.input2} value={status} onChange={onStatusChange}>
          <option value="">{labels.allDrivers}</option>
          <option value="active">{labels.active}</option>
          <option value="inactive">{labels.inactive}</option>
        </select>
        {user?.role === "platform_admin" ? (
          <select className={styles.input2} value={tenantId} onChange={onTenantIdChange}>
            <option value="">{labels.allCompanies}</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        ) : (
          <select className={styles.input2} value={zone} onChange={onZoneChange}>
            <option value="">{labels.zone}</option>
            {zones.map((z) => <option key={z}>{z}</option>)}
          </select>
        )}
      </div>

      {drivers.isError && (
        <p className={styles.cardSemibold} role="alert">{(drivers.error as Error).message}</p>
      )}
      {drivers.data && rows.length === 0 && (
        <div className={styles.cardCenterText}>
          <p className={styles.muted}>{labels.noDriversYet}</p>
          {canManage && (
            <button className={styles.btnLime2} onClick={onShowFormClick2}>+ {labels.addDriver}</button>
          )}
        </div>
      )}
      <div className={styles.gridColsGrid2}>
        {rows.map((d) => (
          <article key={d.id} className={`${styles.cardMinWidth0} ${d.active ? styles.inheritText : styles.faded}`}>
            <div className={styles.row}>
              <span aria-hidden className={styles.navyPillShapeCentered}>
                {format.initials(d.name)}
              </span>
              <div className={styles.flexGrowMinWidth0Row}>
                <p className={styles.rowCenterRow2}>
                  <Link href={`/drivers/${d.id}`} className={styles.strong2}>{d.name}</Link>
                  <span className={`${styles.pillShapeBoldTiny} ${d.active ? styles.lime : styles.navyMuted}`}>
                    {d.active ? labels.active : labels.inactive}
                  </span>
                </p>
                <p className={styles.mutedSmallTruncate}>
                  {driverMeta(d)}
                </p>
                <p className={styles.mutedSmall} dir="ltr">{d.phone || d.email}</p>
              </div>
              {d.phone && (
                <a href={callHref(d)} aria-label={`${labels.callDriver} ${d.name}`}
                  className={styles.pillNoShrink}><PhoneIcon className={styles.icon5} /></a>
              )}
            </div>
            <div className={styles.gridColsGridCenterText}>
              <div className={styles.lavRoundedMinWidth0}>
                <p className={styles.strongLarge}>{d.stopsToday}</p>
                <p className={styles.mutedSemibold}>{labels.stopsToday}</p>
              </div>
              <div className={styles.lavRoundedMinWidth0}>
                <p className={styles.strongLarge}>{d.deliveredToday}</p>
                <p className={styles.mutedSemibold}>{labels.delivered}</p>
              </div>
              <div className={styles.lavRoundedMinWidth0}>
                <p className={styles.strongLarge}>{format.rate(d.successRate)}</p>
                <p className={styles.mutedSemibold}>{labels.successRateShort}</p>
              </div>
              <div className={styles.lavRoundedMinWidth0}>
                <p className={styles.strongSmallTruncate}>{format.cashHeld(d.cashHeld)}</p>
                <p className={styles.mutedSemibold}>{labels.cashHeld}</p>
              </div>
            </div>
            <p className={styles.mutedTinyTruncate}>
              {labels.todayStopsLabel}: {d.assignedToday} {labels.assignedLabel} ·{" "}
              {d.deliveredToday} {labels.delivered} · {d.failedToday} {labels.failed} ·{" "}
              {labels.lastActivity}: {d.lastActivityAt
                ? format.dateTime(d.lastActivityAt)
                : labels.never}
            </p>
          </article>
        ))}
      </div>
    </Shell>
  );
}
