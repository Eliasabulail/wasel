import { CURRENCY_DECIMALS, formatMoney, toMinor, type Currency } from "@wasel/shared";

export type Lang = "en" | "ar";

/** Money is always integer minor units. JOD has 3 decimals, ILS/USD 2.
 *  All money/date/rate formatting for screens goes through here so pages
 *  never do their own minor-unit or locale math. */

export const moneyText = (minor: number, currency: Currency, lang: Lang) =>
  formatMoney(minor, currency, lang);

/** COD amount, or an em dash when there is nothing to collect. */
export const codText = (minor: number, currency: Currency, lang: Lang) =>
  minor > 0 ? formatMoney(minor, currency, lang) : "—";

export type CashHeld = Record<string, number>;

export function normalizeCashHeld(cash?: CashHeld | null): CashHeld {
  if (!cash) return {};
  return Object.fromEntries(
    Object.entries(cash).filter(([c, v]) =>
      c in CURRENCY_DECIMALS && typeof v === "number" && Number.isFinite(v)),
  );
}

export const cashHeldText = (cash: CashHeld | null | undefined, lang: Lang) =>
  Object.entries(normalizeCashHeld(cash))
    .map(([c, v]) => formatMoney(v, c as Currency, lang))
    .join(" · ") || formatMoney(0, "ILS", lang);

/** Major-unit input (form field) to integer minor units. */
export const parseMajorToMinor = (value: string | number, currency: Currency) => {
  const major = Number(value || 0);
  // Invalid text must not become NaN minor units sent to the API.
  return Number.isFinite(major) ? toMinor(major, currency) : 0;
};

export const minorToMajor = (minor: number, currency: Currency) =>
  minor / 10 ** CURRENCY_DECIMALS[currency];

/** Minor units as the major-unit string shown in amount inputs. */
export const minorInputText = (minor: number, currency: Currency) =>
  String(minorToMajor(minor, currency));

/** The API reports 100 when there is no delivery history yet; a null or
 *  missing rate from older payloads means the same. */
export const normalizeSuccessRate = (rate?: number | null) =>
  rate == null || Number.isNaN(rate) ? 100 : rate;

export const rateText = (rate?: number | null) => `${normalizeSuccessRate(rate)}%`;

const localeOf = (lang: Lang) => (lang === "ar" ? "ar-PS" : "en-GB");

export const dateText = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleDateString(localeOf(lang));

export const dateTimeText = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleString(localeOf(lang));

/** Plain locale date with no explicit locale, as the cash screen showed. */
export const plainDateText = (iso: string) => new Date(iso).toLocaleDateString();

export const trackTimeText = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleString(localeOf(lang), {
    hour: "2-digit", minute: "2-digit", day: "numeric", month: "short",
  });

export const weekdayText = (lang: Lang) =>
  new Date().toLocaleDateString(localeOf(lang), { weekday: "long" });

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
