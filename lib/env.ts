import "server-only";
import { decrypt } from "@dotenvx/primitives";

const ENCRYPTED = "encrypted:";
const reported = new Set<string>();

function privateKeys(): string[] {
  return Object.entries(process.env)
    .filter(([name]) => name.startsWith("DOTENV_PRIVATE_KEY"))
    .flatMap(([, value]) => (value ?? "").split(","))
    .map((key) => key.trim())
    .filter(Boolean);
}

/**
 * A server env var, decrypted if it needs to be, or undefined when it's empty or can't be decrypted.
 *
 * The npm scripts decrypt the .env files before Next starts. Vercel's functions don't start through
 * them, so there Next reads the committed .env.production as it is and every value is still
 * `encrypted:...`. Those are decrypted here, on first read, with the DOTENV_PRIVATE_KEY_* set on the
 * host, and the result is kept in process.env.
 */
export function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  if (!value) return undefined;
  if (!value.startsWith(ENCRYPTED)) return value;

  for (const key of privateKeys()) {
    try {
      const plain = decrypt(key, value).trim();
      process.env[name] = plain;
      return plain || undefined;
    } catch {
      // Not the key for this value. Try the next one.
    }
  }

  if (!reported.has(name)) {
    reported.add(name);
    console.error(
      `[env] ${name} is encrypted, and no DOTENV_PRIVATE_KEY_* on this host decrypts it. ` +
        "Set DOTENV_PRIVATE_KEY_PRODUCTION in the host's environment variables. See README, Configuration.",
    );
  }
  return undefined;
}
