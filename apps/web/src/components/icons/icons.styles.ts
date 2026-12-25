export const styles = {
  defaultIcon: "h-5 w-5",
  smallIcon: "h-4 w-4",
} as const;

export const iconClass = (className: string) => `shrink-0 ${className}`;
export const rtlIconClass = (className: string) => `shrink-0 ${className} rtl:-scale-x-100`;
