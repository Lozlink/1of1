import { instagramUrl, shop, sloganText, tiktokUrl, type TradingDay } from "@/lib/shop";

type OpenDay = Extract<TradingDay, { open: string }>;

/** schema.org description of the shop for search engines. Trading hours join in once `shop.hours` is filled. */
export function shopJsonLd() {
  const openDays = shop.hours.filter((day): day is OpenDay => "open" in day);

  return {
    "@context": "https://schema.org",
    "@type": "HairSalon",
    name: shop.name,
    slogan: sloganText,
    telephone: shop.phone.e164,
    email: shop.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: shop.address.street,
      addressLocality: shop.address.suburb,
      addressRegion: shop.address.state,
      postalCode: shop.address.postcode,
      addressCountry: shop.address.country,
    },
    sameAs: [instagramUrl, tiktokUrl],
    ...(openDays.length > 0 && {
      openingHoursSpecification: openDays.map((day) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: `https://schema.org/${day.day}`,
        opens: day.open,
        closes: day.close,
      })),
    }),
  };
}
