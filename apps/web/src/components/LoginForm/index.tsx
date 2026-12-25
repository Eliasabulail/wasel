"use client";
/** Real email + password login. No demo accounts, no prefill. */
import { LockIcon } from "@/components/icons";
import { useLoginForm } from "./useLoginForm";
import { styles } from "./LoginForm.styles";

export function LoginForm() {
  const { email, password, login, labels, onSubmit, onEmailChange, onPasswordChange } = useLoginForm();
  return (
    <form className={styles.grid} onSubmit={onSubmit}>
      <label>
        <span className={styles.fieldLabel}>{labels.email}</span>
        <input className={styles.input} dir="ltr" type="email" autoComplete="username" required
          value={email} onChange={onEmailChange} placeholder="you@company.ps" />
      </label>
      <label>
        <span className={styles.fieldLabel}>{labels.password}</span>
        <input className={styles.input} dir="ltr" type="password" autoComplete="current-password" required
          value={password} onChange={onPasswordChange} />
      </label>
      {login.error && (
        <p className={styles.redRoundedSemibold} role="alert">
          {(login.error as Error).message}
        </p>
      )}
      <button className={styles.btnLimeFullWidth} disabled={login.isPending}>
        <LockIcon className={styles.icon5} />{labels.login}
      </button>
    </form>
  );
}
