"use client";
import Link from "next/link";
import { ChevronIcon } from "@/components/icons";
import { useBackToMore } from "./useBackToMore";
import { styles } from "./BackToMore.styles";

export function BackToMore() {
  const { labels } = useBackToMore();
  return (
    <Link href="/more" className={styles.pillWhiteCardShadow}>
      <ChevronIcon className={styles.flipped} />{labels.backToMore}
    </Link>
  );
}
