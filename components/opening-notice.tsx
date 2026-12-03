"use client";

import { useSyncExternalStore } from "react";
import { TextLink } from "@/components/links";
import { googleCalendarUrl, openingPhase, type OpeningPhase } from "@/lib/opening";
import type { GrandOpening } from "@/lib/shop";

type Props = {
  opening: GrandOpening;
  shopName: string;
  street: string;
  suburb: string;
  /** Full address for the calendar entry. */
  location: string;
};

// Re-check once a minute so the notice drops off without a reload when the opening ends.
function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
}

/**
 * The grand opening notice. It is prerendered as "upcoming"; in the browser it labels the day
 * and removes itself once the opening has finished.
 */
export function OpeningNotice({ opening, shopName, street, suburb, location }: Props) {
  const phase = useSyncExternalStore<OpeningPhase>(
    subscribe,
    () => openingPhase(Date.now(), opening),
    () => "upcoming",
  );

  if (phase === "over") return null;

  const chip = {
    upcoming: null,
    "this-week": `This ${opening.weekday}`,
    tomorrow: "Tomorrow",
    today: "Today",
  }[phase];

  return (
    <section
      id="grand-opening"
      aria-labelledby="grand-opening-title"
      className="mx-auto w-full max-w-site px-gutter pt-[clamp(32px,5vw,64px)] pb-[clamp(40px,6vw,80px)]"
    >
      <div className="flex flex-wrap items-center gap-x-[18px] gap-y-3.5">
        <h2 id="grand-opening-title" className="didone text-subheading font-semibold">
          Grand opening
        </h2>
        {chip && (
          <span className="rounded-full border border-gold px-3.5 py-1 text-[0.95rem] font-semibold text-gold">
            {chip}
          </span>
        )}
      </div>

      <p className="didone mt-1.5 text-date font-extrabold tracking-[-0.015em] text-balance">
        <time className="metal metal-gold" dateTime={opening.startsAt}>
          {opening.weekday} {opening.date}
        </time>
      </p>

      <div className="mt-[clamp(14px,2vw,24px)] flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 text-lede">
        <p>
          <strong className="font-semibold">{opening.time}</strong>{" "}
          <span className="text-chrome">
            at {street}, {suburb}
          </span>
        </p>
        <TextLink href={googleCalendarUrl(opening, `${shopName} grand opening`, location)} external>
          Add to Google Calendar
        </TextLink>
      </div>
    </section>
  );
}
