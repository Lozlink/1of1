import "server-only";

export type SquareConfig = {
  token: string;
  locationId: string;
  environment: "sandbox" | "production";
};

const warned = new Set<string>();

/**
 * An env var's value, or undefined if it's empty or still encrypted. Next reads the .env files
 * itself too, so if the app is started without the npm scripts (which decrypt them with dotenvx)
 * it would otherwise send the `encrypted:...` text to Square as the token.
 */
function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  if (!value) return undefined;
  if (value.startsWith("encrypted:")) {
    if (!warned.has(name)) {
      warned.add(name);
      console.error(
        `[booking] ${name} is still encrypted, so online booking is off. Start the site with the npm scripts ` +
          "and make sure the dotenvx private key is available. See README, Configuration.",
      );
    }
    return undefined;
  }
  return value;
}

/**
 * Square credentials from the environment, or null until they are set.
 * Online booking stays off (and the site falls back to phone and `shop.bookingUrl`) while this is null.
 */
export function squareConfig(): SquareConfig | null {
  const token = env("SQUARE_ACCESS_TOKEN");
  const locationId = env("SQUARE_LOCATION_ID");
  if (!token || !locationId) return null;

  const environment = env("SQUARE_ENVIRONMENT")?.toLowerCase() === "production" ? "production" : "sandbox";
  return { token, locationId, environment };
}

export function onlineBookingConfigured(): boolean {
  return squareConfig() !== null;
}
