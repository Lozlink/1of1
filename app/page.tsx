import { BarberPole } from "@/components/barber-pole";
import { Hero } from "@/components/hero";
import { OpeningNotice } from "@/components/opening-notice";
import { PriceList } from "@/components/price-list";
import { ShopDetails } from "@/components/shop-details";
import { SiteFooter } from "@/components/site-footer";
import { Socials } from "@/components/socials";
import { addressOneLine, shop } from "@/lib/shop";
import { shopJsonLd } from "@/lib/structured-data";

export default function Home() {
  return (
    <>
      <main className="flex-1">
        <Hero />
        <div className="mx-auto w-full max-w-site px-gutter">
          <BarberPole />
        </div>
        {shop.grandOpening && (
          <OpeningNotice
            opening={shop.grandOpening}
            shopName={shop.name}
            street={shop.address.street}
            suburb={shop.address.suburb}
            location={addressOneLine}
          />
        )}
        {shop.services.length > 0 && <PriceList services={shop.services} />}
        <ShopDetails />
        <Socials />
      </main>
      <SiteFooter />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(shopJsonLd()).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}
