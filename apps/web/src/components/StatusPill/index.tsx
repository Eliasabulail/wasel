"use client";
import { useStatusPill } from "./useStatusPill";
import { styles } from "./StatusPill.styles";
import type { StatusPillProps } from "./StatusPill.types";

export function StatusPill({ status }: StatusPillProps) {
  const { label, colorClass, dotClass } = useStatusPill(status);
  return (
    <span className={`${styles.pill} ${colorClass}`}>
      <span aria-hidden className={`${styles.dot} ${dotClass}`} />
      {label}
    </span>
  );
}
