import { ButtonLink } from "@/components/links";
import { shop } from "@/lib/shop";

/** Shown while Square isn't connected, is unreachable, or the owner has paused online booking. */
export function BookingUnavailable({ bookingUrl }: { bookingUrl: string | null }) {
  return (
    <div className="mx-auto w-full max-w-site px-gutter pb-[clamp(40px,6vw,80px)]">
      <p className="max-w-[38ch] text-lede text-chrome">
        Online booking isn&apos;t available right now. Call or message the shop and we&apos;ll find you a time.
      </p>
      <div className="mt-[clamp(22px,3vw,36px)] flex flex-wrap gap-3">
        <ButtonLink variant="plate" href={`tel:${shop.phone.e164}`}>
          Call {shop.phone.display}
        </ButtonLink>
        {bookingUrl && (
          <ButtonLink href={bookingUrl} external>
            Book on Square
          </ButtonLink>
        )}
      </div>
    </div>
  );
}
