"use server";

import { squareConfig } from "@/lib/booking/config";
import {
  createBooking,
  describeSquareError,
  findOpening,
  findOrCreateCustomer,
  getBookingSetup,
  isPlanError,
  outcomeUnknown,
  rejectedField,
  searchAvailability,
} from "@/lib/booking/square";
import { addDays, dateKeyAt, isDateKey, startOfDay } from "@/lib/booking/time";
import type {
  BookAppointmentResult,
  BookableService,
  BookingSetup,
  DaySlots,
  DetailField,
  FindTimesInput,
  FindTimesResult,
  Slot,
} from "@/lib/booking/types";
import { shop } from "@/lib/shop";

const SOMETHING_WENT_WRONG = `Something went wrong on our end. Try again, or call ${shop.phone.display} to book.`;
const NOT_TAKING_BOOKINGS = `Online booking isn't available right now. Call ${shop.phone.display} to book.`;
const TIME_TAKEN = "Someone just booked that time. Pick another one.";
const MAYBE_BOOKED = `We couldn't confirm your booking. It may still have gone through, so call ${shop.phone.display} to check before booking again.`;

// Server Actions are public POST endpoints: everything below treats its input as untrusted.

function isId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

function parseFindTimesInput(raw: unknown): FindTimesInput | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { serviceId, barberId, weekOf } = raw as Record<string, unknown>;
  if (!isId(serviceId) || !(barberId === null || isId(barberId))) return null;
  if (typeof weekOf !== "string" || !isDateKey(weekOf)) return null;
  return { serviceId, barberId, weekOf };
}

async function loadSetup(): Promise<BookingSetup | null> {
  if (!squareConfig()) return null;
  try {
    const setup = await getBookingSetup();
    return setup.open ? setup : null;
  } catch {
    // Logged inside getBookingSetup.
    return null;
  }
}

/** Checks the service and barber against Square's lists rather than trusting the browser. */
function resolveChoice(
  setup: BookingSetup,
  serviceId: string,
  barberId: string | null,
): { service: BookableService; barberName: string | null } | null {
  const service = setup.services.find((s) => s.id === serviceId);
  if (!service) return null;

  if (barberId === null) {
    return setup.anyBarber || setup.skipBarberChoice ? { service, barberName: null } : null;
  }
  const barber = setup.barbers.find((b) => b.id === barberId);
  if (!barber || (service.barberIds.length > 0 && !service.barberIds.includes(barber.id))) return null;
  return { service, barberName: barber.name };
}

/** Open times for one service over seven days from `weekOf`, grouped by day in the shop's time zone. */
export async function findTimes(raw: FindTimesInput): Promise<FindTimesResult> {
  const input = parseFindTimesInput(raw);
  if (!input) return { ok: false, message: "That choice isn't available. Reload the page and try again." };

  const setup = await loadSetup();
  if (!setup) return { ok: false, message: NOT_TAKING_BOOKINGS };
  if (!resolveChoice(setup, input.serviceId, input.barberId)) {
    return { ok: false, message: "That choice isn't available. Reload the page and try again." };
  }

  const keys = Array.from({ length: 7 }, (_, i) => addDays(input.weekOf, i));
  const now = Date.now();
  // Inside the week, and inside the window the owner allows in Square (e.g. "at least 2 hours ahead").
  const from = Math.max(startOfDay(input.weekOf, setup.timeZone), now + setup.minLeadSeconds * 1000);
  const to = Math.min(startOfDay(addDays(input.weekOf, 7), setup.timeZone), now + setup.maxLeadSeconds * 1000);

  const byDay = new Map<string, Slot[]>(keys.map((key) => [key, []]));

  if (to > from) {
    try {
      const availabilities = await searchAvailability({
        serviceId: input.serviceId,
        barberId: input.barberId,
        from,
        to,
      });

      // With "any barber" Square returns one entry per free barber; the customer only needs the time.
      const seen = new Set<number>();
      for (const availability of availabilities) {
        const barberId = availability.appointmentSegments?.[0]?.teamMemberId;
        if (!availability.startAt || !barberId) continue;
        const start = Date.parse(availability.startAt);
        if (start < from || start >= to || seen.has(start)) continue;
        seen.add(start);
        byDay.get(dateKeyAt(start, setup.timeZone))?.push({ startAt: availability.startAt, barberId });
      }
    } catch (error) {
      console.error(`[booking] Availability search failed. ${describeSquareError(error)}`);
      return { ok: false, message: "Couldn't load times just now. Try again in a moment." };
    }
  }

  const days: DaySlots[] = keys.map((date) => ({
    date,
    slots: (byDay.get(date) ?? []).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt)),
  }));
  return { ok: true, days };
}

/** AU numbers to E.164 (0412 345 678 -> +61412345678). International numbers must start with +. */
function normalizePhone(raw: string): string | null {
  const compact = raw.replace(/[\s().-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;
  if (/^0[2-578]\d{8}$/.test(compact)) return `+61${compact.slice(1)}`;
  if (/^61[2-578]\d{8}$/.test(compact)) return `+${compact}`;
  return null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function bookAppointment(
  _previous: BookAppointmentResult,
  formData: FormData,
): Promise<BookAppointmentResult> {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : "";
  };

  // Hidden from people; form-filling bots tend to fill it in.
  if (field("website")) return { status: "error", message: SOMETHING_WENT_WRONG };

  const serviceId = field("serviceId");
  const barberId = field("barberId") || null;
  const startAt = Date.parse(field("startAt"));
  if (!isId(serviceId) || !(barberId === null || isId(barberId)) || Number.isNaN(startAt)) {
    return { status: "error", message: "Pick a service and a time first." };
  }

  const givenName = field("givenName");
  const familyName = field("familyName");
  const email = field("email").toLowerCase();
  const phone = normalizePhone(field("phone"));
  const note = field("note");

  const fieldErrors: Partial<Record<DetailField, string>> = {};
  if (!givenName || givenName.length > 60) fieldErrors.givenName = "Enter your first name.";
  if (!familyName || familyName.length > 60) fieldErrors.familyName = "Enter your last name.";
  if (!phone) fieldErrors.phone = "Enter a phone number, like 0412 345 678.";
  if (!EMAIL.test(email) || email.length > 254) fieldErrors.email = "Enter an email address, like name@example.com.";
  if (note.length > 500) fieldErrors.note = "Keep the note under 500 characters.";
  if (Object.keys(fieldErrors).length > 0 || !phone) {
    return { status: "invalid", message: "Check the details below.", fieldErrors };
  }

  const setup = await loadSetup();
  if (!setup) return { status: "error", message: NOT_TAKING_BOOKINGS };
  const choice = resolveChoice(setup, serviceId, barberId);
  if (!choice) return { status: "error", message: "That service or barber isn't available any more. Reload the page." };
  const now = Date.now();
  if (startAt < now + setup.minLeadSeconds * 1000 || startAt > now + setup.maxLeadSeconds * 1000) {
    return { status: "taken", message: TIME_TAKEN };
  }

  try {
    // Ask Square again rather than trusting the time the page showed: it may have gone since, and a
    // seller-level token would let Square double-book it. Duration, barber and catalog version come from here too.
    const opening = await findOpening({ serviceId, barberId, startAt });
    if (!opening) return { status: "taken", message: TIME_TAKEN };

    const customerId = await findOrCreateCustomer({ givenName, familyName, email, phone });

    let booking: Awaited<ReturnType<typeof createBooking>>;
    try {
      booking = await createBooking({
        startAt: opening.startAt,
        segment: opening.segment,
        customerId,
        note: note || null,
      });
    } catch (error) {
      // Only this write can leave a booking behind on failure. Everything before it is safe to retry.
      if (outcomeUnknown(error)) {
        console.error(`[booking] Booking outcome unknown, customer told to call. ${describeSquareError(error)}`);
        return { status: "error", message: MAYBE_BOOKED, uncertain: true };
      }
      throw error;
    }

    const barberName =
      choice.barberName ?? setup.barbers.find((b) => b.id === opening.segment.teamMemberId)?.name ?? null;

    return {
      status: "booked",
      booking: {
        id: booking.id ?? "",
        startAt: booking.startAt ?? opening.startAt,
        durationMinutes: opening.segment.durationMinutes ?? choice.service.durationMinutes,
        pending: booking.status === "PENDING",
        serviceName: choice.service.variant ? `${choice.service.name}, ${choice.service.variant}` : choice.service.name,
        barberName,
        givenName,
      },
    };
  } catch (error) {
    console.error(`[booking] Booking failed. ${describeSquareError(error)}`);

    if (isPlanError(error)) {
      console.error(
        "[booking] Square refused the booking because of the seller's plan. The access token has seller-level " +
          "permissions, which need Appointments Plus or Premium. Use a token with buyer-level APPOINTMENTS_WRITE " +
          "only, or upgrade the plan. See README, Online booking.",
      );
    }

    const rejected = rejectedField(error);
    if (rejected?.includes("phone")) {
      return { status: "invalid", message: "Check the details below.", fieldErrors: { phone: "Square couldn't use that phone number. Check it and try again." } };
    }
    if (rejected?.includes("email")) {
      return { status: "invalid", message: "Check the details below.", fieldErrors: { email: "Square couldn't use that email address. Check it and try again." } };
    }
    if (rejected?.includes("start_at")) return { status: "taken", message: TIME_TAKEN };

    return { status: "error", message: SOMETHING_WENT_WRONG };
  }
}
