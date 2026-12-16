// Display formatting. Every time is shown in UTC, because the oracle's slots are UTC.
const money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const eur0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const int = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const usd0 = (v: number) => money0.format(v);
export const usd2 = (v: number) => money2.format(v);
/** Money paid or owed, to the cent, never rounded up: $5.9994654 shows as $5.99, not $6.00. */
export const usd2down = (v: number) => money2.format(Math.floor(v * 100 + 1e-9) / 100);
/** Exact to the stroop, for payouts a reader can check against the transaction. */
export const usd7 = (v: number) => `$${v.toFixed(7)}`;
export const eur = (v: number) => eur0.format(v);
export const whole = (v: number) => int.format(v);
export const rate = (v: number, digits = 4) => v.toFixed(digits);

const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const dayYearFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const hmFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export const day = (unix: number) => dayFmt.format(new Date(unix * 1000));
export const dayYear = (unix: number) => dayYearFmt.format(new Date(unix * 1000));
export const hm = (unix: number) => hmFmt.format(new Date(unix * 1000));
export const stamp = (unix: number) => `${day(unix)}, ${hm(unix)} UTC`;
export const daysBetween = (from: number, to: number) => Math.round((to - from) / 86_400);
export const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;
