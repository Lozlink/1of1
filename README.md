# 1OF1 Barbers

Marketing site for 1OF1 Barbers, Shop 3/140-144 Polding Street, Fairfield Heights NSW 2165.

Next.js 16 (App Router), TypeScript, Tailwind CSS 4, npm.

```bash
npm run dev     # http://localhost:3000
npm run build
npm run lint
```

## Where things live

| Path | What it holds |
| --- | --- |
| `lib/shop.ts` | Every fact the site states: name, slogan, address, phone, socials, hours, services, booking link, grand opening |
| `lib/opening.ts` | Date logic for the grand opening notice and its calendar link |
| `lib/structured-data.ts` | schema.org JSON-LD, built from `lib/shop.ts` |
| `lib/booking/` | Square connection for online booking: credentials, API calls, time zone helpers |
| `app/book/` | The booking page and its server actions |
| `components/` | One component per page section; the booking form is in `components/booking/` |
| `app/globals.css` | Brand tokens (`@theme`), the metal lettering utilities and the barber pole |
| `assets/logo.png` | Logo, cropped from the owner's original |

## Filling in the gaps

Two parts of the page are built but stay hidden until `lib/shop.ts` has values for them:

- `hours`: the Hours row shows a "call or message" line until this is filled, then a table. The same data feeds the JSON-LD.
- `services`: the "Cuts and prices" section.

`bookingUrl` is a stopgap: while the Square keys below aren't set, a "Book a cut" button in the hero links to it.

The grand opening notice removes itself in the browser once `grandOpening.endsAt` has passed. Set `grandOpening` to `null` afterwards to drop it from the build.

## Configuration

Settings live in two env files:

| File | Used by | Holds | In git |
| --- | --- | --- | --- |
| `.env.development` | `npm run dev` | Sandbox values | No. Plain text, on your machine only |
| `.env.production` | `npm run build`, `npm start` | Live values | Yes, encrypted with [dotenvx](https://dotenvx.com) |

`.env.example` lists every variable. Edit `.env.development` directly. Change `.env.production` only through dotenvx, so values are encrypted as they're written:

```bash
npx dotenvx set SQUARE_ACCESS_TOKEN "EAAA..." -f .env.production
```

The first time you set a value in a file, dotenvx creates a key pair for that file and asks where to keep the private key: a `.env.keys` file (gitignored) or the macOS Keychain. Either works locally. Keep a copy of the private keys in a password manager too. Without them the files can't be decrypted, and every value has to be entered again.

To read the values back: `npx dotenvx get -f .env.production`.

The npm scripts decrypt the files before starting Next. If a private key is missing they stop with `[DECRYPTION_FAILED]` rather than start with scrambled values. With no env files at all the site still runs, with online booking off. Running `next` directly skips the decryption; the server log then says the Square values are still encrypted, and booking stays off.

On the server, set `DOTENV_PRIVATE_KEY_PRODUCTION` as an environment variable (print it with `npx dotenvx keypair DOTENV_PRIVATE_KEY_PRODUCTION -f .env.production`), then build and start with `npm run build` and `npm start`. That assumes a host that runs `npm start`, such as a VPS or a Docker container. Serverless hosts like Vercel never run it, so the server code there doesn't get the decrypted values.

`.env.local` still works for unencrypted local overrides. It takes priority over the files above and is never committed.

Set `NEXT_PUBLIC_SITE_URL` to the live origin (for example `https://example.com.au`) so share-image URLs are absolute.

## Online booking

`/book` takes bookings straight into Square Appointments. Square holds everything: the site keeps no booking data of its own, and the shop manages bookings in the Square app as usual.

Until `SQUARE_ACCESS_TOKEN` and `SQUARE_LOCATION_ID` are set, `/book` asks people to call, and the hero falls back to `bookingUrl`. Once they're set, the hero's main button becomes "Book a cut".

The home page is built ahead of time, so the hero button only changes on the next build. After adding or removing the Square values, redeploy. `/book` itself reads them on every request.

### What to set up in Square

The page lists whatever Square says is bookable, so the setup happens in Square, not in code:

- **Services** are Square Appointments services with a duration, marked as bookable online. Each variation shows as its own option.
- **Barbers** are team members who are bookable at this location. A service only offers the barbers assigned to it.
- **Online booking** must be on for the location. Turning it off in Square takes `/book` offline too.

The page also follows these Square booking settings:

| Square setting | Effect on `/book` |
| --- | --- |
| Booking lead time (minimum and maximum) | Which days and times are offered |
| Customers can choose "any staff" | Shows an "Any barber" option |
| Skip staff selection | Hides the barber step |
| Accept all bookings / review requests | Confirms straight away, or says the shop will confirm |
| Cancellation policy text | Shown above the confirm button |

Services, barbers and settings are cached for about a minute. Availability is always read live, and is checked again just before the booking is made.

### Credentials

| Variable | Value |
| --- | --- |
| `SQUARE_ACCESS_TOKEN` | Access token from the Square Developer Dashboard |
| `SQUARE_LOCATION_ID` | The shop's location ID |
| `SQUARE_ENVIRONMENT` | `sandbox` or `production` (defaults to `sandbox`) |

Sandbox values go in `.env.development` and live ones in `.env.production` (see Configuration).

The token needs these permissions: `APPOINTMENTS_READ`, `APPOINTMENTS_WRITE`, `APPOINTMENTS_BUSINESS_SETTINGS_READ`, `ITEMS_READ`, `CUSTOMERS_READ`, `CUSTOMERS_WRITE`, `MERCHANT_PROFILE_READ`.

**Check the Appointments plan before going live.** Square only lets an app create bookings with *seller-level* permissions if the shop pays for Appointments Plus or Premium. *Buyer-level* booking, which is what this page does, works on the free plan. A personal access token from the Developer Dashboard carries every permission on the account, so on the free plan it may be refused. If that happens the server log says `Square refused the booking because of the seller's plan`, and customers see a "call the shop" message. Either move to Plus or Premium, or use an OAuth token granted only the scopes listed above, without `APPOINTMENTS_ALL_WRITE`. Do one test booking in production before announcing it.

### Testing in the sandbox

1. In the Developer Dashboard, open the sandbox test account's Square Dashboard and set up Appointments there: a service or two, a bookable team member, business hours, and online booking turned on.
2. Set the sandbox access token and location ID in `.env.development`, with `SQUARE_ENVIRONMENT=sandbox`.
3. Book through `/book` and check the booking appears in the sandbox Square Dashboard.

Sandbox locations are often set to a US time zone. `/book` shows times in the location's own time zone, so the times will look off until you change it.

### What it doesn't do

- Customers can't reschedule or cancel online. They call the shop, or use the links in Square's own confirmation messages if the shop has those turned on in Square.
- Square sends confirmation emails and texts according to the shop's Square notification settings, not this site.
- **There's no rate limiting yet.** The only spam protection is a hidden form field, which stops simple form bots but not someone scripting the booking endpoint. A script could fill the calendar with fake bookings, or put a stranger's email and number in so Square sends them confirmations. Before going live, add a challenge such as Cloudflare Turnstile or Vercel BotID to `bookAppointment` in `app/book/actions.ts`, and ideally a per-IP rate limit. Until then, setting Square to review booking requests is a reasonable stopgap.
- If Square doesn't answer in time when the booking is being created, the customer is told it may have gone through and to call before trying again. That avoids a second booking but costs a phone call.
- A returning customer is matched to their Square customer record only when both email and phone match. Otherwise a new record is made, which Square can merge later. The customer record is made before the booking, so a failed booking can still leave one behind.
