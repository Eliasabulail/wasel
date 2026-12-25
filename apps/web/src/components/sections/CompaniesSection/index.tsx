"use client";
import { useCompaniesSection } from "./useCompaniesSection";
import { styles } from "./CompaniesSection.styles";

export function CompaniesSection() {
  const { merchantNames, company, companyMut, allowed, lang, user, companies, msg, labels, roleLabel, onSubmit, onCompanyNameChange, onCompanyBranchChange, onCompanyOwnerNameChange, onCompanyOwnerEmailChange, onCompanyOwnerPasswordChange } = useCompaniesSection();
  if (!allowed) {
    return (
      <p className={styles.cardMuted}>{labels.noData}</p>
    );
  }
  return (
    <>
      {msg && <p className={styles.msgOk} role="status">{msg}</p>}
      {companies.length === 0 && <p className={styles.cardMuted}>{labels.noCompaniesYet}</p>}
      {companies.map((tn) => (
        <section key={tn.id} className={styles.card}>
          <b>{tn.name}</b> · {tn.branch} · plan {tn.plan}
          <p className={styles.mutedSmall}>{labels.merchant}: {merchantNames(tn) || "—"}</p>
          <ul className={styles.smallStack}>
            {tn.staff.map((st) => <li key={st.id} className={styles.spaceBetweenRow}><span>{st.name}</span><span className={styles.muted}>{roleLabel(st.role) ?? st.role} · {st.email}</span></li>)}
          </ul>
        </section>
      ))}
      {user?.role === "platform_admin" && (
        <form className={styles.cardGridColsGrid} onSubmit={onSubmit}>
          <h3 className={styles.strong}>{labels.createCompany}</h3>
          <input className={styles.input} placeholder={labels.companyName} required value={company.name} onChange={onCompanyNameChange} />
          <input className={styles.input} placeholder={labels.branch} value={company.branch} onChange={onCompanyBranchChange} />
          <input className={styles.input} placeholder={labels.ownerName} value={company.ownerName} onChange={onCompanyOwnerNameChange} />
          <input className={styles.input} dir="ltr" type="email" placeholder={labels.ownerEmail} value={company.ownerEmail} onChange={onCompanyOwnerEmailChange} />
          <input className={styles.input} dir="ltr" type="password" autoComplete="new-password" placeholder={labels.initialPassword} minLength={8} value={company.ownerPassword} onChange={onCompanyOwnerPasswordChange} />
          <button className={styles.btnLime} disabled={companyMut.isPending}>{labels.createCompany}</button>
        </form>
      )}
    </>
  );
}
