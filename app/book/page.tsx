import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import logo from "@/assets/logo.png";
import { BarberPole } from "@/components/barber-pole";
import { BookingFlow } from "@/components/booking/booking-flow";
import { BookingUnavailable } from "@/components/booking/booking-unavailable";
import { TextLink } from "@/components/links";
import { SiteFooter } from "@/components/site-footer";
import { squareConfig } from "@/lib/booking/config";
import { getBookingSetup } from "@/lib/booking/square";
import { dateKeyAt } from "@/lib/booking/time";
import type { BookingSetup } from "@/lib/booking/types";
import { shop } from "@/lib/shop";

const title = `Book a cut | ${shop.name} ${shop.address.suburb}`;
const description = `Book a cut at ${shop.name}, ${shop.address.street}, ${shop.address.suburb}. Pick a service, a barber and a time.`;

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    type: "website",
    locale: "en_AU",
    siteName: shop.name,
    title,
    description,
    url: "/book",
  },
};

export default function BookPage() {
  return (
    <>
      <main className="flex-1">
        <header className="mx-auto flex w-full max-w-site flex-wrap items-center justify-between gap-x-8 gap-y-2 px-gutter pt-4 pb-3">
          {/* Same artwork as the home page, drawn on black: screen blending drops the black. */}
          <Link href="/" className="block">
            <Image
              src={logo}
              alt={`${shop.name} home`}
              sizes="120px"
              loading="eager"
              className="h-[clamp(56px,7vw,80px)] w-auto mix-blend-screen"
            />
          </Link>
          <TextLink href={`tel:${shop.phone.e164}`} className="text-base text-chrome">
            {shop.phone.display}
          </TextLink>
        </header>
        <div className="mx-auto w-full max-w-site px-gutter">
          <BarberPole />
          <h1 className="didone mt-[clamp(28px,4vw,56px)] mb-[clamp(20px,3vw,36px)] text-heading font-bold">
            <span className="metal">Book a cut</span>
          </h1>
        </div>
        <Suspense fallback={<BookingSkeleton />}>
          <Booking />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

/** Reads Square on every request, so a build without keys (or a Square outage at deploy) never sticks. */
async function Booking() {
  await connection();

  if (!squareConfig()) return <BookingUnavailable bookingUrl={shop.bookingUrl} />;

  // Errors are logged inside getBookingSetup; the customer gets the phone number instead.
  const setup = await getBookingSetup().catch(() => null);
  if (!setup) return <BookingUnavailable bookingUrl={shop.bookingUrl} />;
  if (!setup.open || setup.services.length === 0 || setup.barbers.length === 0) {
    return <BookingUnavailable bookingUrl={setup.bookingSiteUrl ?? shop.bookingUrl} />;
  }

  return <BookingFlow setup={setup} {...bookableDays(setup)} />;
}

/**
 * First and last days the owner's lead-time settings allow, from now. Safe to read the clock here:
 * it only runs inside <Booking>, after connection(), so once per request and never at build time.
 */
function bookableDays(setup: BookingSetup): { firstDay: string; lastDay: string } {
  const now = Date.now();
  return {
    firstDay: dateKeyAt(now + setup.minLeadSeconds * 1000, setup.timeZone),
    lastDay: dateKeyAt(now + setup.maxLeadSeconds * 1000, setup.timeZone),
  };
}

function BookingSkeleton() {
  return (
    <div className="mx-auto w-full max-w-site px-gutter pb-[clamp(40px,6vw,80px)]" aria-busy="true">
      <p role="status" className="text-lede text-chrome">
        Loading services…
      </p>
      <div className="mt-6 grid gap-3" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[76px] rounded-[3px] border border-gunmetal motion-safe:animate-pulse" />
        ))}
      </div>
    </div>
  );
}
