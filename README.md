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
| `components/` | One component per page section |
| `app/globals.css` | Brand tokens (`@theme`), the metal lettering utilities and the barber pole |
| `assets/logo.png` | Logo, cropped from the owner's original |

## Filling in the gaps

Three parts of the page are built but stay hidden until `lib/shop.ts` has values for them:

- `hours`: the Hours row shows a "call or message" line until this is filled, then a table. The same data feeds the JSON-LD.
- `services`: the "Cuts and prices" section.
- `bookingUrl`: the "Book a cut" button in the hero.

The grand opening notice removes itself in the browser once `grandOpening.endsAt` has passed. Set `grandOpening` to `null` afterwards to drop it from the build.

## Configuration

Set `NEXT_PUBLIC_SITE_URL` to the live origin (for example `https://example.com.au`) so share-image URLs are absolute.
