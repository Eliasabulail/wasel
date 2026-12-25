"use client";
import { Shell } from "@/components/Shell";
import { PackageIcon } from "@/components/icons";
import { useNewShipmentScreen } from "./useNewShipmentScreen";
import { styles } from "./NewShipmentScreen.styles";

export function NewShipmentScreen() {
  const { user, f, merchants, create, cities, currencies, serviceTypes, labels, onSubmit, onMerchantIdChange, onExternalOrderIdChange, onRecipientNameChange, onRecipientPhoneChange, onCityChange, onAreaChange, onLandmarkChange, onNotesChange, onWeightKgChange, onServiceTypeChange, onCodChange, onCurrencyChange } = useNewShipmentScreen();
  return (
    <Shell>
      <h1 className={styles.pageTitleRowCenterRow}><span aria-hidden className={styles.coralWhiteTextRounded}><PackageIcon /></span>{labels.createShipment}</h1>
      <form className={styles.cardGridColsGrid} onSubmit={onSubmit}>
        {user?.role !== "merchant" && (
          <label><span className={styles.fieldLabel}>{labels.merchant}</span>
            <select className={styles.input} value={f.merchantId} onChange={onMerchantIdChange}>
              <option value="">{labels.merchant}…</option>
              {(merchants.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            {merchants.data?.length === 0 && (
              <span className={styles.coralTextSemiboldSmall}>{labels.noMerchantYet}</span>
            )}</label>
        )}
        <label><span className={styles.fieldLabel}>External order ID</span>
          <input className={styles.input} dir="ltr" value={f.externalOrderId} onChange={onExternalOrderIdChange} placeholder="ORDER-1234" /></label>
        <label><span className={styles.fieldLabel}>{labels.recipient} *</span>
          <input className={styles.input} required value={f.recipientName} onChange={onRecipientNameChange} /></label>
        <label><span className={styles.fieldLabel}>{labels.phone} *</span>
          <input className={styles.input} dir="ltr" required value={f.recipientPhone} onChange={onRecipientPhoneChange} placeholder="+97059…" /></label>
        <label><span className={styles.fieldLabel}>{labels.city} *</span>
          <select className={styles.input} value={f.city} onChange={onCityChange}>
            {cities.map((c) => <option key={c}>{c}</option>)}
          </select></label>
        <label><span className={styles.fieldLabel}>{labels.area}</span>
          <input className={styles.input} value={f.area} onChange={onAreaChange} /></label>
        <label><span className={styles.fieldLabel}>{labels.landmark}</span>
          <input className={styles.input} value={f.landmark} onChange={onLandmarkChange} /></label>
        <label><span className={styles.fieldLabel}>{labels.notes}</span>
          <input className={styles.input} value={f.notes} onChange={onNotesChange} /></label>
        <label><span className={styles.fieldLabel}>{labels.weight}</span>
          <input className={styles.input} dir="ltr" type="number" step="0.1" min="0.1" value={f.weightKg} onChange={onWeightKgChange} /></label>
        <label><span className={styles.fieldLabel}>{labels.service}</span>
          <select className={styles.input} value={f.serviceType} onChange={onServiceTypeChange}>
            {serviceTypes.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select></label>
        <label><span className={styles.fieldLabel}>{labels.codAmount}</span>
          <input className={styles.input} dir="ltr" type="number" step="0.001" min="0" value={f.cod} onChange={onCodChange} /></label>
        <label><span className={styles.fieldLabel}>{labels.currency}</span>
          <select className={styles.input} value={f.currency} onChange={onCurrencyChange}>
            {currencies.map((c) => <option key={c}>{c}</option>)}
          </select></label>
        {create.error && <p className={styles.box}>{(create.error as Error).message}</p>}
        <button className={styles.btnCoralFullWidth} disabled={create.isPending}>{labels.createShipment}</button>
      </form>
    </Shell>
  );
}
