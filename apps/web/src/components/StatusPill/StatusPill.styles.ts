export const styles = {
  pill: "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold",
  dot: "h-1.5 w-1.5 rounded-full",
} as const;

export const statusColors: Record<string, string> = {
  delivered: "bg-lime2/40", out_for_delivery: "bg-coral-light text-[#9a2f14]", failed_attempt: "bg-red-100 text-red-800",
  created: "bg-amber-100 text-amber-900", cancelled: "bg-navy/10 text-navy/60", returned: "bg-navy/10 text-navy/60",
  assigned: "bg-violet2/15 text-violet-900", picked_up: "bg-violet2/15 text-violet-900", at_hub: "bg-violet2/15 text-violet-900",
  return_in_transit: "bg-navy/10 text-navy/60",
};
export const statusDots: Record<string, string> = {
  delivered: "bg-lime2-dark", out_for_delivery: "bg-coral", failed_attempt: "bg-red-500",
  created: "bg-amber-500", assigned: "bg-violet2", picked_up: "bg-violet2", at_hub: "bg-violet2",
};
