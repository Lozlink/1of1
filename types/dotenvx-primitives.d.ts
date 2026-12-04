// The package ships without types. Only the one function this project uses.
declare module "@dotenvx/primitives" {
  /** Decrypts an `encrypted:...` value from a dotenvx file. Throws if the private key doesn't match. */
  export function decrypt(privateKey: string, value: string): string;
}
