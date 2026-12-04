/**
 * Everything the site says about the shop lives here.
 * Empty `hours` and empty `services` keep those parts off the page.
 */

export type DayName =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday"
  | "Sunday";

/** `open` and `close` are 24-hour "HH:MM" in shop local time. */
export type TradingDay =
  | { day: DayName; open: string; close: string }
  | { day: DayName; closed: true };

export type Service = {
  name: string;
  /** Display string, e.g. "$45" or "from $30". */
  price: string;
};

export type GrandOpening = {
  weekday: DayName;
  /** e.g. "6 December" */
  date: string;
  /** e.g. "12 pm to 2 pm" */
  time: string;
  /** ISO 8601 with offset. */
  startsAt: string;
  endsAt: string;
};

export type Shop = {
  name: string;
  /** IANA zone the shop trades in. Booking times are shown in it. */
  timeZone: string;
  /** One entry per line of the headline. */
  slogan: string[];
  intro: string;
  phone: { display: string; e164: string };
  email: string;
  address: {
    street: string;
    suburb: string;
    state: string;
    postcode: string;
    country: string;
  };
  socials: { instagram: string; tiktok: string };
  bookingUrl: string | null;
  hours: TradingDay[];
  services: Service[];
  grandOpening: GrandOpening | null;
};

export const shop: Shop = {
  name: "1OF1 Barbers",
  timeZone: "Australia/Sydney",
  slogan: ["One of one.", "Never one of many."],
  intro: "A new barbershop on Polding Street, Fairfield Heights.",
  phone: { display: "0450 980 063", e164: "+61450980063" },
  email: "1of1barbers@gmail.com",
  address: {
    street: "Shop 3/140-144 Polding Street",
    suburb: "Fairfield Heights",
    state: "NSW",
    postcode: "2165",
    country: "AU",
  },
  socials: { instagram: "1of1_barbers", tiktok: "1of1barbers" },

  // Still to come from the owner.
  // Square's hosted booking page. Only used while the Square API keys aren't set (see README, Online booking).
  bookingUrl: null,
  hours: [], // e.g. { day: "Monday", open: "09:00", close: "18:00" }, { day: "Tuesday", closed: true }
  services: [], // e.g. { name: "Skin fade", price: "$45" }

  grandOpening: {
    weekday: "Sunday",
    date: "6 December",
    time: "12 pm to 2 pm",
    startsAt: "2026-12-06T12:00:00+11:00",
    endsAt: "2026-12-06T14:00:00+11:00",
  },
};

export const sloganText = shop.slogan.join(" ").replaceAll(" ", " ");

export const addressLines = [
  shop.address.street,
  `${shop.address.suburb} ${shop.address.state} ${shop.address.postcode}`,
] as const;

export const addressOneLine = addressLines.join(", ");

export const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addressOneLine)}`;

export const instagramUrl = `https://www.instagram.com/${shop.socials.instagram}`;
export const tiktokUrl = `https://www.tiktok.com/@${shop.socials.tiktok}`;

/** "09:00" -> "9 am", "17:30" -> "5:30 pm" */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  const suffix = h < 12 ? "am" : "pm";
  return m === 0 ? `${hour} ${suffix}` : `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatTradingDay(day: TradingDay): string {
  return "closed" in day ? "Closed" : `${formatTime(day.open)} to ${formatTime(day.close)}`;
}
