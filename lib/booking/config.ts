import "server-only";
import { readEnv } from "@/lib/env";

export type SquareConfig = {
  token: string;
  locationId: string;
  environment: "sandbox" | "production";
};

/**
 * Square credentials from the environment, or null until they are set.
 * Online booking stays off (and the site falls back to phone and `shop.bookingUrl`) while this is null.
 */
export function squareConfig(): SquareConfig | null {
  const token = readEnv("SQUARE_ACCESS_TOKEN");
  const locationId = readEnv("SQUARE_LOCATION_ID");
  if (!token || !locationId) return null;

  const environment = readEnv("SQUARE_ENVIRONMENT")?.toLowerCase() === "production" ? "production" : "sandbox";
  return { token, locationId, environment };
}

export function onlineBookingConfigured(): boolean {
  return squareConfig() !== null;
}
