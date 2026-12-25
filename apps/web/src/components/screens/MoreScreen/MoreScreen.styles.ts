export const styles = {
  pageTitle: "page-title",
  navyWhiteTextPanelRadius: "flex items-center gap-3 rounded-[1.6rem] bg-navy p-4 text-white shadow-card transition active:scale-[.99]",
  limePillShapeCentered: "grid h-14 w-14 shrink-0 place-items-center rounded-full bg-lime2 text-xl font-black text-navy",
  flexGrowMinWidth0Row: "min-w-0 flex-1",
  strongLargeTruncate: "block truncate text-lg font-black",
  fadedWhiteWhiteTextSmall: "block truncate text-sm text-white/70",
  fadedWhiteWhiteText: "h-5 w-5 text-white/60",
  sectionTitleMutedTiny: "section-title !mt-5 text-xs uppercase tracking-widest text-navy/45",
  cardClipped: "card !p-0 overflow-hidden",
  icon5: "h-5 w-5",
  strongBlock: "block font-black",
  mutedSmallTruncate: "block truncate text-sm text-navy/55",
  lavPillShapeStrong: "rounded-full bg-lav px-2.5 py-1 text-xs font-black",
  muted: "h-5 w-5 text-navy/35",
  coralPillShapeRowCenter: "mt-5 flex min-h-[52px] w-full items-center justify-center rounded-full bg-coral-light font-black text-[#9a2f14] transition active:scale-[.98]",
  roundedCenteredRowCenter: "grid h-11 w-11 shrink-0 place-items-center rounded-2xl",
  card: "card",
  bold: "font-bold",
} as const;

export const menuRow = "flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-start transition active:bg-lav";
export const menuRowBordered = `${menuRow} border-t border-navy/5`;
export const menuTiles: Record<string, string> = {
  companies: "bg-lav text-navy", merchants: "bg-coral-light text-[#9a2f14]",
  staff: "bg-lime2/35 text-navy", drivers: "bg-lav text-navy",
  reports: "bg-lav text-navy", notifications: "bg-amber-100 text-amber-900",
  cash: "bg-lime2/35 text-navy", merchant: "bg-coral-light text-[#9a2f14]",
  settings: "bg-lav text-navy", language: "bg-lime2/35 text-navy",
};
