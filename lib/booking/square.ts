import "server-only";
import { cacheLife } from "next/cache";
import { SquareClient, SquareEnvironment, SquareError, SquareTimeoutError, type Square } from "square";
import { squareConfig, type SquareConfig } from "@/lib/booking/config";
import type { Barber, BookableService, BookingSetup } from "@/lib/booking/types";
import { shop } from "@/lib/shop";

const DAY_MS = 86_400_000;
/** Square's default is 60 s. A customer waiting on a button gives up well before that. */
const TIMEOUT_SECONDS = 15;
/**
 * The SDK retries 408, 429 and 5xx, waiting as long as Square's Retry-After asks (up to 60 s each).
 * One retry keeps a customer-facing request from hanging for minutes.
 */
const MAX_RETRIES = 1;
/** Used when the owner hasn't set a booking window in Square. */
const DEFAULT_MAX_LEAD_SECONDS = 60 * 86_400;

let cached: { key: string; client: SquareClient } | null = null;

function squareClient(config: SquareConfig): SquareClient {
  const key = `${config.environment}:${config.token}`;
  if (cached?.key !== key) {
    cached = {
      key,
      client: new SquareClient({
        token: config.token,
        environment: config.environment === "production" ? SquareEnvironment.Production : SquareEnvironment.Sandbox,
        timeoutInSeconds: TIMEOUT_SECONDS,
        maxRetries: MAX_RETRIES,
      }),
    };
  }
  return cached.client;
}

export function requireSquareConfig(): SquareConfig {
  const config = squareConfig();
  if (!config) throw new Error("Square is not configured. Set SQUARE_ACCESS_TOKEN and SQUARE_LOCATION_ID.");
  return config;
}

// ---------------------------------------------------------------------------
// Errors

/** One line for the server log: status, codes, fields and Square's explanation. */
export function describeSquareError(error: unknown): string {
  if (error instanceof SquareError) {
    const details = error.errors
      .map((e) => `${e.code}${e.field ? ` [${e.field}]` : ""}${e.detail ? `: ${e.detail}` : ""}`)
      .join("; ");
    return `Square ${error.statusCode ?? "error"}: ${details || error.message}`;
  }
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/**
 * Whether a failed write may still have gone through: the request timed out, the connection dropped,
 * or Square failed on its side. The customer should check with the shop rather than try again.
 */
export function outcomeUnknown(error: unknown): boolean {
  if (error instanceof SquareTimeoutError) return true;
  if (error instanceof SquareError) return error.statusCode === undefined || error.statusCode >= 500;
  return true;
}

/** The request field Square rejected, e.g. "phone_number", if it named one. */
export function rejectedField(error: unknown): string | null {
  if (!(error instanceof SquareError) || error.statusCode !== 400) return null;
  return error.errors.find((e) => e.field)?.field ?? null;
}

/**
 * Square refuses seller-level booking writes unless the seller pays for Appointments Plus or Premium.
 * Seen as a 403 on CreateBooking.
 */
export function isPlanError(error: unknown): boolean {
  return (
    error instanceof SquareError &&
    error.statusCode === 403 &&
    error.errors.some((e) => /subscription/i.test(e.detail ?? ""))
  );
}

// ---------------------------------------------------------------------------
// Setup: services, barbers and the owner's booking settings

function formatPrice(variation: Square.CatalogItemVariation): string {
  const money = variation.priceMoney;
  if (variation.pricingType === "VARIABLE_PRICING" || money?.amount == null) return "Price varies";
  const cents = Number(money.amount);
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: money.currency ?? "AUD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

function presentAt(object: Square.CatalogObjectBase, locationId: string): boolean {
  if (object.absentAtLocationIds?.includes(locationId)) return false;
  return object.presentAtAllLocations !== false || (object.presentAtLocationIds ?? []).includes(locationId);
}

function text(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

async function listServices(client: SquareClient, locationId: string): Promise<BookableService[]> {
  const services: BookableService[] = [];
  let cursor: string | undefined;

  // Ten pages of 100 is far beyond any one shop's service list; the cap only guards against a cursor loop.
  for (let page = 0; page < 10; page++) {
    const response = await client.catalog.searchItems({
      productTypes: ["APPOINTMENTS_SERVICE"],
      enabledLocationIds: [locationId],
      archivedState: "ARCHIVED_STATE_NOT_ARCHIVED",
      sortOrder: "ASC",
      limit: 100,
      cursor,
    });

    for (const object of response.items ?? []) {
      if (object.type !== "ITEM" || object.isDeleted || !object.itemData) continue;
      const item = object.itemData;
      if (item.isArchived) continue;

      const variations = (item.variations ?? []).flatMap((v) =>
        v.type === "ITEM_VARIATION" && !v.isDeleted && v.itemVariationData && presentAt(v, locationId)
          ? [{ id: v.id, data: v.itemVariationData }]
          : [],
      );
      // Square's "bookable online" switch, and a length, are what make a service bookable here.
      const bookable = variations
        .filter(({ data }) => data.availableForBooking !== false && data.serviceDuration != null)
        .sort((a, b) => (a.data.ordinal ?? 0) - (b.data.ordinal ?? 0));

      for (const { id, data } of bookable) {
        services.push({
          id,
          name: text(item.name) ?? "Service",
          variant: bookable.length > 1 ? text(data.name) : null,
          description: text(item.descriptionPlaintext) ?? text(item.description),
          durationMinutes: Math.round(Number(data.serviceDuration) / 60_000),
          price: formatPrice(data),
          barberIds: data.teamMemberIds ?? [],
        });
      }
    }

    cursor = response.cursor;
    if (!cursor) break;
  }

  return services;
}

async function listBarbers(client: SquareClient, locationId: string): Promise<Barber[]> {
  const barbers: Barber[] = [];
  const pages = await client.bookings.teamMemberProfiles.list({ bookableOnly: true, locationId, limit: 100 });
  for await (const profile of pages) {
    if (!profile.teamMemberId || profile.isBookable === false) continue;
    barbers.push({
      id: profile.teamMemberId,
      name: text(profile.displayName) ?? "Barber",
      description: text(profile.description),
    });
  }
  return barbers;
}

/**
 * Everything the booking page needs from Square, cached for a minute or so.
 * Throws when Square can't be reached: a thrown error is not cached, so the next request tries again.
 */
export async function getBookingSetup(): Promise<BookingSetup> {
  "use cache";
  cacheLife("minutes");

  const config = requireSquareConfig();
  const client = squareClient(config);

  try {
    const [business, locationProfile, location, services, barbers] = await Promise.all([
      client.bookings.getBusinessProfile(),
      client.bookings.retrieveLocationBookingProfile({ locationId: config.locationId }),
      client.locations.get({ locationId: config.locationId }),
      listServices(client, config.locationId),
      listBarbers(client, config.locationId),
    ]);

    const profile = business.businessBookingProfile;
    const settings = profile?.businessAppointmentSettings;
    const onlineBookingEnabled = locationProfile.locationBookingProfile?.onlineBookingEnabled !== false;

    // A service only one unbookable barber performs can't be booked, so it stays off the list.
    const bookableIds = new Set(barbers.map((barber) => barber.id));
    const bookableServices = services
      .filter((s) => s.barberIds.length === 0 || s.barberIds.some((id) => bookableIds.has(id)))
      .map((s) => ({ ...s, barberIds: s.barberIds.filter((id) => bookableIds.has(id)) }));

    return {
      open: profile?.bookingEnabled !== false && onlineBookingEnabled,
      services: bookableServices,
      barbers,
      anyBarber: settings?.anyTeamMemberBookingEnabled !== false,
      skipBarberChoice: settings?.skipBookingFlowStaffSelection === true,
      requiresAcceptance: profile?.bookingPolicy === "REQUIRES_ACCEPTANCE",
      cancellationPolicy: text(settings?.cancellationPolicyText),
      minLeadSeconds: settings?.minBookingLeadTimeSeconds ?? 0,
      maxLeadSeconds: settings?.maxBookingLeadTimeSeconds ?? DEFAULT_MAX_LEAD_SECONDS,
      bookingSiteUrl: onlineBookingEnabled ? text(locationProfile.locationBookingProfile?.bookingSiteUrl) : null,
      timeZone: text(location.location?.timezone) ?? shop.timeZone,
    };
  } catch (error) {
    console.error(`[booking] Could not load services and barbers from Square. ${describeSquareError(error)}`);
    if (error instanceof SquareError && error.statusCode === 401) {
      console.error(
        `[booking] Square rejected the access token. Check SQUARE_ACCESS_TOKEN, and that SQUARE_ENVIRONMENT ` +
          `(now "${config.environment}") matches where the token came from: sandbox or production.`,
      );
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Availability

type AvailabilityQuery = {
  serviceId: string;
  barberId: string | null;
  /** Epoch ms. Square wants a window of 24 hours to 31 days; shorter ones are stretched to 24 hours. */
  from: number;
  to: number;
};

export async function searchAvailability(query: AvailabilityQuery): Promise<Square.Availability[]> {
  const config = requireSquareConfig();
  const to = Math.max(query.to, query.from + DAY_MS);

  const response = await squareClient(config).bookings.searchAvailability({
    query: {
      filter: {
        startAtRange: { startAt: new Date(query.from).toISOString(), endAt: new Date(to).toISOString() },
        locationId: config.locationId,
        segmentFilters: [
          {
            serviceVariationId: query.serviceId,
            ...(query.barberId && { teamMemberIdFilter: { any: [query.barberId] } }),
          },
        ],
      },
    },
  });

  return response.availabilities ?? [];
}

/** The live availability that starts exactly at `startAt`, or null if it has gone. */
export async function findOpening(query: {
  serviceId: string;
  barberId: string | null;
  startAt: number;
}): Promise<{ startAt: string; segment: Square.AppointmentSegment } | null> {
  // Start the window a minute early so an inclusive or exclusive range edge can't drop the slot.
  const availabilities = await searchAvailability({
    serviceId: query.serviceId,
    barberId: query.barberId,
    from: query.startAt - 60_000,
    to: query.startAt - 60_000 + DAY_MS,
  });

  for (const availability of availabilities) {
    const segment = availability.appointmentSegments?.[0];
    if (!availability.startAt || !segment?.teamMemberId) continue;
    if (Date.parse(availability.startAt) !== query.startAt) continue;
    if (query.barberId && segment.teamMemberId !== query.barberId) continue;
    return { startAt: availability.startAt, segment };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Customers and bookings

export type CustomerDetails = {
  givenName: string;
  familyName: string;
  email: string;
  /** E.164, e.g. +61412345678. */
  phone: string;
};

/**
 * Reuses a customer only when both email and phone match, so knowing someone's email isn't
 * enough to book under their record. Otherwise adds a new customer to the shop's directory.
 */
export async function findOrCreateCustomer(details: CustomerDetails): Promise<string> {
  const client = squareClient(requireSquareConfig());

  const existing = await client.customers.search({
    limit: BigInt(1),
    query: {
      filter: {
        emailAddress: { exact: details.email },
        phoneNumber: { exact: details.phone },
      },
    },
  });
  const match = existing.customers?.[0]?.id;
  if (match) return match;

  const created = await client.customers.create({
    idempotencyKey: crypto.randomUUID(),
    givenName: details.givenName,
    familyName: details.familyName,
    emailAddress: details.email,
    phoneNumber: details.phone,
  });
  if (!created.customer?.id) throw new Error("Square created a customer but returned no ID.");
  return created.customer.id;
}

export async function createBooking(input: {
  startAt: string;
  segment: Square.AppointmentSegment;
  customerId: string;
  note: string | null;
}): Promise<Square.Booking> {
  const config = requireSquareConfig();

  // The key makes the SDK's retries (after a 429 or 5xx) safe: Square returns the first booking rather than
  // making another. It does not cover a timeout, which the SDK doesn't retry; see outcomeUnknown.
  // The longer timeout here makes that rarer, since a timed-out write leaves the customer unsure.
  const response = await squareClient(config).bookings.create({
    idempotencyKey: crypto.randomUUID(),
    booking: {
      startAt: input.startAt,
      locationId: config.locationId,
      customerId: input.customerId,
      ...(input.note && { customerNote: input.note }),
      appointmentSegments: [
        {
          teamMemberId: input.segment.teamMemberId,
          serviceVariationId: input.segment.serviceVariationId,
          serviceVariationVersion: input.segment.serviceVariationVersion,
          durationMinutes: input.segment.durationMinutes,
        },
      ],
    },
  }, { timeoutInSeconds: 25 });

  if (!response.booking?.id) throw new Error("Square accepted the booking but returned no ID.");
  return response.booking;
}
