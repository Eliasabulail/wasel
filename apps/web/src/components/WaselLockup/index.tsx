"use client";
/** Icon + "Wasel واصل" wordmark. Zero logic — no hook file. */
import { RibbonWIcon } from "@/components/RibbonWIcon";
import { styles } from "./WaselLockup.styles";
import type { WaselLockupProps } from "./WaselLockup.types";

export function WaselLockup({ dark = false, iconClassName = styles.defaultIcon, textClassName = styles.defaultText }: WaselLockupProps) {
  return (
    <span className={styles.rowCenterRow}>
      <RibbonWIcon className={iconClassName} />
      <span className={`${styles.strongTightTracking} ${textClassName} ${dark ? styles.whiteText : styles.inheritText}`}>
        Wasel <span className={styles.coralText}>واصل</span>
      </span>
    </span>
  );
}
