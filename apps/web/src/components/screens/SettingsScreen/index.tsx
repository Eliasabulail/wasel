"use client";
import { Shell } from "@/components/Shell";
import { LockIcon, UserIcon } from "@/components/icons";
import { useSettingsScreen } from "./useSettingsScreen";
import { styles } from "./SettingsScreen.styles";

export function SettingsScreen() {
  const { showLoginGate, user, f, change, roleLine, labels, onSubmit, onCurrentPasswordChange, onNewPasswordChange, onConfirmPasswordChange, handleClick } = useSettingsScreen();
  if (showLoginGate || !user) {
    return (
      <Shell><div className={styles.card2}><p className={styles.bold}>{labels.login}</p></div></Shell>
    );
  }
  return (
    <Shell>
      <div className={styles.box}>
        <h1 className={styles.pageTitleRowCenterRow}>
          <span aria-hidden className={styles.navyRoundedCentered}><UserIcon /></span>
          {labels.settings}
        </h1>
        <div className={styles.card}>
          <p className={styles.strong}>{user.name}</p>
          <p className={styles.mutedSmall} dir="ltr">{user.email}</p>
          <p className={styles.mutedSmall2}>
            {roleLine}
          </p>
        </div>
        <form className={styles.cardGrid} onSubmit={onSubmit}>
          <h2 className={styles.rowCenterStrongRow}>
            <LockIcon className={styles.muted} />{labels.changePassword}
          </h2>
          <label>
            <span className={styles.fieldLabel}>{labels.currentPassword}</span>
            <input className={styles.input} dir="ltr" type="password" autoComplete="current-password" required
              value={f.currentPassword} onChange={onCurrentPasswordChange} />
          </label>
          <label>
            <span className={styles.fieldLabel}>{labels.newPassword}</span>
            <input className={styles.input} dir="ltr" type="password" autoComplete="new-password" required minLength={8}
              value={f.newPassword} onChange={onNewPasswordChange} />
            <span className={styles.mutedTinyBlock}>{labels.passwordHint}</span>
          </label>
          <label>
            <span className={styles.fieldLabel}>{labels.confirmPassword}</span>
            <input className={styles.input} dir="ltr" type="password" autoComplete="new-password" required minLength={8}
              value={f.confirmPassword} onChange={onConfirmPasswordChange} />
          </label>
          {change.error && (
            <p className={styles.redRoundedSemibold} role="alert">
              {(change.error as Error).message}
            </p>
          )}
          {change.isSuccess && <p className={styles.msgOk} role="status">{labels.passwordChanged}</p>}
          <button className={styles.btnLimeFullWidth} disabled={change.isPending}>
            {labels.changePassword}
          </button>
        </form>
        <button className={styles.btnCoralFullWidth}
          onClick={handleClick}>
          {labels.signOut}
        </button>
      </div>
    </Shell>
  );
}
