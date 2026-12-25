"use client";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { StatusPill } from "@/components/StatusPill";
import { StoreIcon } from "@/components/icons";
import { useMerchantScreen } from "./useMerchantScreen";
import { styles } from "./MerchantScreen.styles";

export function MerchantScreen() {
  const { user, shipments, settlements, keys, hooks, newKey, webhookUrl, msg, endpointLabel, titleSuffix, labels, format, onCreateKeyClick, onWebhookUrlChange, onSaveHookClick } = useMerchantScreen();
  return (
    <Shell>
      <div className={styles.rowCenterRow}>
        <h1 className={styles.pageTitleRowCenterFlexGrow}><span aria-hidden className={styles.navyRoundedCentered}><StoreIcon /></span>{labels.merchant}{titleSuffix}</h1>
        <Link href="/shipments/new" className={styles.btnCoral}>{labels.newShipment}</Link>
      </div>
      {user?.role !== "merchant" && <p className={styles.cardSmall}>{labels.merchantStaffNote}</p>}
      {msg && <p className={styles.msgOkBreakAll} role="status">{msg}</p>}

      <div className={styles.stack}>
        {shipments.data?.items.length === 0 && <p className={styles.cardMuted}>{labels.noShipmentsYet}</p>}
        {(shipments.data?.items ?? []).map((s) => (
          <Link key={s.id} href={`/shipments/${s.id}`} className={styles.cardRowCenterRow}>
            <span className={styles.flexGrowRow}><b>{s.trackingNumber}</b> <StatusPill status={s.status} />
              <span className={styles.mutedSmallBlock}>{s.recipientName} · {s.city} · {s.merchantName}</span></span>
            <b>{format.cod(s.codMinor, s.currency)}</b>
          </Link>
        ))}
      </div>

      <h2 className={styles.sectionTitle}>{labels.settlements} / payouts</h2>
      <div className={styles.stack}>
        {(settlements.data ?? []).map((s) => (
          <div key={s.id} className={styles.card}><b>{s.merchantName}</b> · {s.status} · net <b>{format.money(s.netMinor, s.currency)}</b>
            <span className={styles.mutedSmallBlock}>COD {format.money(s.codMinor, s.currency)} − fees {format.money(s.feesMinor, s.currency)}</span></div>
        ))}
        {settlements.data?.length === 0 && <p className={styles.cardMuted}>{labels.noData}</p>}
      </div>

      <h2 className={styles.sectionTitle}>{labels.apiKeys}</h2>
      <div className={styles.card}>
        <p className={styles.mutedSmall}>Create shipments from your store: <code dir="ltr">{endpointLabel}</code> with header <code dir="ltr">x-api-key</code> and an idempotency key (your order ID).</p>
        {(keys.data ?? []).map((k) => <p key={k.id} className={styles.small} dir="ltr">{k.label} · {k.prefix}… {k.revoked ? "(revoked)" : ""}</p>)}
        {newKey && <p className={styles.navyRoundedSmall} dir="ltr">{newKey}<span className={styles.fadedWhiteWhiteTextBlock}>Shown once — only a hash is stored.</span></p>}
        <button className={styles.btnNavy} onClick={onCreateKeyClick}>Create API key</button>
      </div>

      <h2 className={styles.sectionTitle}>{labels.webhooks}</h2>
      <div className={styles.card}>
        <p className={styles.mutedSmall}>Signed status webhooks (<code dir="ltr">x-wasel-signature: sha256=…</code>) update the order in your store.</p>
        {(hooks.data?.webhooks ?? []).map((w, i) => <p key={i} className={styles.smallBreakAll} dir="ltr">{w.url} {w.active ? "· active" : ""}</p>)}
        <div className={styles.row}>
          <input className={styles.input} dir="ltr" placeholder="https://your-store.example/webhooks/wasel" value={webhookUrl} onChange={onWebhookUrlChange} />
          <button className={styles.btnNavyNoShrink} onClick={onSaveHookClick}>{labels.save}</button>
        </div>
        <h3 className={styles.bold}>Delivery log</h3>
        {(hooks.data?.deliveries ?? []).map((d) => (
          <p key={d.id} className={styles.smallBottomBorder}>
            <b className={d.status === "delivered" ? styles.box : styles.coralText}>{d.status}</b> {d.event}
            <span className={styles.mutedBlockBreakAll} dir="ltr">{d.url} {d.httpStatus ? `· HTTP ${d.httpStatus}` : ""} {d.error ?? ""}</span>
          </p>
        ))}
        {hooks.data?.deliveries.length === 0 && <p className={styles.mutedSmall2}>{labels.noData}</p>}
      </div>
    </Shell>
  );
}
