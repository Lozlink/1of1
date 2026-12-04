import type { GrandOpening } from "@/lib/shop";

export type OpeningPhase = "upcoming" | "this-week" | "tomorrow" | "today" | "over";

const DAY_MS = 86_400_000;
const sydneyDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" });

/** Calendar date in Sydney as UTC midnight, so two of them subtract to whole days. */
function sydneyDate(ms: number): number {
  return Date.parse(sydneyDay.format(ms));
}

/** Where `now` sits relative to the opening, by Sydney calendar day. */
export function openingPhase(now: number, opening: GrandOpening): OpeningPhase {
  if (now > Date.parse(opening.endsAt)) return "over";
  const days = Math.round((sydneyDate(Date.parse(opening.startsAt)) - sydneyDate(now)) / DAY_MS);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 7) return "this-week";
  return "upcoming";
}

/** "2026-12-06T12:00:00+11:00" -> "20261206T010000Z" */
function calendarStamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");
}

export function googleCalendarUrl(
  event: Pick<GrandOpening, "startsAt" | "endsAt">,
  title: string,
  location: string,
): string {
  const dates = `${calendarStamp(event.startsAt)}/${calendarStamp(event.endsAt)}`;
  return (
    "https://calendar.google.com/calendar/render?action=TEMPLATE" +
    `&text=${encodeURIComponent(title)}&dates=${dates}&location=${encodeURIComponent(location)}`
  );
}
