/** Shapes shared by the server and the booking form. Plain data only: these cross into the browser. */

export type BookableService = {
  /** Square item variation ID: the thing a booking is made against. */
  id: string;
  name: string;
  /** Variation name when the item has more than one, e.g. "Long hair". */
  variant: string | null;
  description: string | null;
  durationMinutes: number;
  /** "$45", "$42.50" or "Price varies". */
  price: string;
  /** Barbers Square lists for this service. Empty means any bookable barber. */
  barberIds: string[];
};

export type Barber = {
  id: string;
  name: string;
  description: string | null;
};

/** What the booking page needs from Square, read once and cached briefly. */
export type BookingSetup = {
  /** False when the owner has turned online booking off in Square. */
  open: boolean;
  services: BookableService[];
  barbers: Barber[];
  /** Customers may pick "Any barber". */
  anyBarber: boolean;
  /** The owner has told Square to skip the barber step. */
  skipBarberChoice: boolean;
  /** Bookings arrive as requests the shop accepts, rather than confirmed straight away. */
  requiresAcceptance: boolean;
  cancellationPolicy: string | null;
  minLeadSeconds: number;
  maxLeadSeconds: number;
  /** Square's own booking page, for when this one can't take the booking. */
  bookingSiteUrl: string | null;
  timeZone: string;
};

export type Slot = { startAt: string; barberId: string };

export type DaySlots = { date: string; slots: Slot[] };

export type FindTimesInput = {
  serviceId: string;
  /** Null for any barber. */
  barberId: string | null;
  /** First day of the seven to search. */
  weekOf: string;
};

export type FindTimesResult = { ok: true; days: DaySlots[] } | { ok: false; message: string };

export type DetailField = "givenName" | "familyName" | "phone" | "email" | "note";

export type ConfirmedBooking = {
  id: string;
  startAt: string;
  durationMinutes: number;
  /** Waiting for the shop to accept. */
  pending: boolean;
  serviceName: string;
  barberName: string | null;
  givenName: string;
};

export type BookAppointmentResult =
  | { status: "idle" }
  | { status: "booked"; booking: ConfirmedBooking }
  | { status: "invalid"; message: string; fieldErrors: Partial<Record<DetailField, string>> }
  /** The time went while the customer was filling in the form. */
  | { status: "taken"; message: string }
  /** `uncertain`: the booking may have been made anyway, so the customer shouldn't simply retry. */
  | { status: "error"; message: string; uncertain?: true };
