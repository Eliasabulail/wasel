"use client";
import { useSignaturePad } from "./useSignaturePad";
import { styles } from "./SignaturePad.styles";
import type { SignaturePadProps } from "./SignaturePad.types";

export function SignaturePad({ onChange }: SignaturePadProps) {
  const { ref, onPointerDown, onPointerMove, onPointerUp } = useSignaturePad(onChange);
  return (
    <canvas ref={ref} width={600} height={220} className={styles.whiteRoundedFullWidth}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} />
  );
}
