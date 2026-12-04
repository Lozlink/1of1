import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import logo from "@/assets/logo.png";
import { ButtonLink, buttonClass } from "@/components/links";
import { onlineBookingConfigured } from "@/lib/booking/config";
import { directionsUrl, shop } from "@/lib/shop";

export function Hero() {
  const bookOnline = onlineBookingConfigured();

  return (
    <div className="mx-auto grid w-full max-w-site items-center gap-1 px-gutter pt-3 pb-[clamp(36px,6vw,88px)] md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-[clamp(16px,3vw,48px)] md:pt-[clamp(28px,5vw,72px)]">
      <div>
        <h1 className="didone text-slogan font-extrabold tracking-[-0.015em] text-balance">
          <span className="sr-only">
            {shop.name}, {shop.address.suburb}.{" "}
          </span>
          {shop.slogan.map((line, i) => (
            <Fragment key={line}>
              {i > 0 && <br />}
              <span className="metal">{line}</span>
            </Fragment>
          ))}
        </h1>
        <p className="mt-[clamp(18px,2.4vw,30px)] text-lede text-chrome md:max-w-[30ch]">{shop.intro}</p>
        <div className="mt-[clamp(22px,3vw,36px)] flex flex-wrap gap-3">
          {/* With Square connected, booking is the main action and the call button steps back. */}
          {bookOnline && (
            <Link href="/book" className={buttonClass("plate")}>
              Book a cut
            </Link>
          )}
          <ButtonLink variant={bookOnline ? "outline" : "plate"} href={`tel:${shop.phone.e164}`}>
            Call {shop.phone.display}
          </ButtonLink>
          {!bookOnline && shop.bookingUrl && (
            <ButtonLink href={shop.bookingUrl} external>
              Book a cut
            </ButtonLink>
          )}
          <ButtonLink href={directionsUrl} external>
            Get directions
          </ButtonLink>
        </div>
      </div>

      {/* The logo is drawn on black: screen blending lets the glow behind it show through. */}
      <div className="relative order-first mx-auto w-full max-w-[520px] before:absolute before:inset-x-[6%] before:inset-y-[8%] before:bg-[radial-gradient(closest-side,rgba(180,186,195,0.2),rgba(180,186,195,0))] md:order-none md:max-w-none">
        <Image
          src={logo}
          alt={`${shop.name} logo: chrome lettering under a gold crown`}
          sizes="(min-width: 768px) 540px, min(100vw, 520px)"
          quality={90}
          preload
          className="relative w-full mix-blend-screen"
        />
      </div>
    </div>
  );
}
