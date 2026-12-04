/**
 * Calendar days are "YYYY-MM-DD" keys in the shop's time zone. Instants are epoch ms or ISO strings.
 * Plain Intl, so this runs the same on the server and in the browser.
 */

const DAY_MS = 86_400_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(key: string, make: () => Intl.DateTimeFormat): Intl.DateTimeFormat {
  let f = formatters.get(key);
  if (!f) {
    f = make();
    formatters.set(key, f);
  }
  return f;
}

/** A real calendar date as "YYYY-MM-DD" (rejects "2026-02-31", which Date would roll into March). */
export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(value);
}

/** The calendar day an instant falls on in `timeZone`. */
export function dateKeyAt(instant: number | string, timeZone: string): string {
  const ms = typeof instant === "string" ? Date.parse(instant) : instant;
  // Built from parts rather than trusting a locale's date order, which browsers have changed before.
  const parts = formatter(`day:${timeZone}`, () =>
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }),
  ).formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function addDays(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** UTC offset of `timeZone` at an instant, in ms. */
function offsetAt(ms: number, timeZone: string): number {
  const name =
    formatter(`offset:${timeZone}`, () => new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }))
      .formatToParts(ms)
      .find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const match = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(name);
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return (match[1] === "-" ? -minutes : minutes) * 60_000;
}

/** The instant local midnight starts the given day in `timeZone`. */
export function startOfDay(key: string, timeZone: string): number {
  const asUtc = Date.parse(`${key}T00:00:00Z`);
  // Second pass corrects the guess when it lands on the far side of a daylight saving change.
  return asUtc - offsetAt(asUtc - offsetAt(asUtc, timeZone), timeZone);
}

/** "Sat", "6", "Dec" for a day key. Day keys are dates, not instants, so they format in UTC. */
export function dayParts(key: string): { weekday: string; day: string; month: string } {
  const ms = Date.parse(`${key}T00:00:00Z`);
  const f = (options: Intl.DateTimeFormatOptions) =>
    formatter(`part:${JSON.stringify(options)}`, () => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", ...options }));
  return {
    weekday: f({ weekday: "short" }).format(ms),
    day: f({ day: "numeric" }).format(ms),
    month: f({ month: "short" }).format(ms),
  };
}

/** "Saturday 6 December" for a day key. */
export function longDay(key: string): string {
  const ms = Date.parse(`${key}T00:00:00Z`);
  return formatter("long-day", () =>
    new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }),
  )
    .format(ms)
    .replace(",", "");
}

/** "10:30 am" in the shop's time zone, with a no-break space so it never wraps. */
export function clockTime(iso: string, timeZone: string): string {
  return formatter(`clock:${timeZone}`, () =>
    new Intl.DateTimeFormat("en-AU", { timeZone, hour: "numeric", minute: "2-digit", hour12: true }),
  )
    .format(Date.parse(iso))
    .replace(/\s/g, " ");
}

/** "6 – 12 Dec" or "29 Dec – 4 Jan" for a run of day keys. */
export function dayRange(first: string, last: string): string {
  const a = dayParts(first);
  const b = dayParts(last);
  return a.month === b.month ? `${a.day} – ${b.day} ${b.month}` : `${a.day} ${a.month} – ${b.day} ${b.month}`;
}

export function durationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}
