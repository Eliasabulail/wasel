"use client";
import { useStaffSection } from "./useStaffSection";
import { styles } from "./StaffSection.styles";

export function StaffSection() {
  const { invite, inviteMut, roleOptions, allowed, lang, user, companies, msg, labels, roleLabel, onSubmit, onInviteTenantIdChange, onInviteNameChange, onInviteEmailChange, onInviteRoleChange, onInvitePasswordChange } = useStaffSection();
  if (!allowed) {
    return (
      <p className={styles.cardMuted}>{labels.noData}</p>
    );
  }
  return (
    <>
      {msg && <p className={styles.msgOk} role="status">{msg}</p>}
      <h2 className={styles.sectionTitle}>{labels.staffList}</h2>
      {companies.length === 0 && <p className={styles.cardMuted}>{labels.noCompaniesYet}</p>}
      {companies.map((tn) => (
        <section key={tn.id} className={styles.card}>
          <b>{tn.name}</b>
          <ul className={styles.smallStack}>
            {tn.staff.map((st) => <li key={st.id} className={styles.spaceBetweenRow}><span>{st.name}</span><span className={styles.muted}>{roleLabel(st.role) ?? st.role} · {st.email}</span></li>)}
            {tn.staff.length === 0 && <li className={styles.muted}>{labels.noData}</li>}
          </ul>
        </section>
      ))}
      <form className={styles.cardGridColsGrid} onSubmit={onSubmit}>
        <h3 className={styles.strong}>{labels.inviteStaff}</h3>
        {user?.role === "platform_admin" && (
          <select className={styles.input} value={invite.tenantId} onChange={onInviteTenantIdChange}>
            <option value="">{labels.companies}…</option>
            {companies.map((tn) => <option key={tn.id} value={tn.id}>{tn.name}</option>)}
          </select>
        )}
        <input className={styles.input} placeholder="Name" required value={invite.name} onChange={onInviteNameChange} />
        <input className={styles.input} dir="ltr" type="email" placeholder="email@company.ps" required value={invite.email} onChange={onInviteEmailChange} />
        <select className={styles.input} value={invite.role} onChange={onInviteRoleChange}>
          {roleOptions.map((x) => <option key={x} value={x}>{roleLabel(x)}</option>)}
        </select>
        <input className={styles.input} dir="ltr" type="password" autoComplete="new-password" placeholder={labels.initialPassword} required minLength={8} value={invite.password} onChange={onInvitePasswordChange} />
        <button className={styles.btnNavy} disabled={inviteMut.isPending}>{labels.inviteStaff}</button>
      </form>
    </>
  );
}
