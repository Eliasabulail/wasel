"use client";
import { useMerchantsSection } from "./useMerchantsSection";
import { styles } from "./MerchantsSection.styles";

export function MerchantsSection() {
  const { merchantNames, merchant, merchantMut, allowed, lang, user, companies, msg, labels, onSubmit, onMerchantTenantIdChange, onMerchantNameChange, onMerchantContactChange } = useMerchantsSection();
  if (!allowed) {
    return (
      <p className={styles.cardMuted}>{labels.noData}</p>
    );
  }
  return (
    <>
      {msg && <p className={styles.msgOk} role="status">{msg}</p>}
      {companies.map((tn) => (
        <section key={tn.id} className={styles.card}>
          <b>{tn.name}</b>
          <p className={styles.mutedSmall}>{merchantNames(tn) || "—"}</p>
        </section>
      ))}
      {companies.length === 0 && <p className={styles.cardMuted}>{labels.noCompaniesYet}</p>}
      <form className={styles.cardGridColsGrid} onSubmit={onSubmit}>
        <h3 className={styles.strong}>{labels.addMerchant}</h3>
        {user?.role === "platform_admin" && (
          <select className={styles.input} required value={merchant.tenantId} onChange={onMerchantTenantIdChange}>
            <option value="">{labels.companies}…</option>
            {companies.map((tn) => <option key={tn.id} value={tn.id}>{tn.name}</option>)}
          </select>
        )}
        <input className={styles.input} placeholder={labels.merchantName} required value={merchant.name} onChange={onMerchantNameChange} />
        <input className={styles.input} placeholder={labels.contact} value={merchant.contact} onChange={onMerchantContactChange} />
        <button className={styles.btnNavy} disabled={merchantMut.isPending}>{labels.addMerchant}</button>
      </form>
    </>
  );
}
