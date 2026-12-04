"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from "react";
import { bookAppointment, findTimes } from "@/app/book/actions";
import { ButtonLink, TextLink, buttonClass } from "@/components/links";
import { addDays, clockTime, dateKeyAt, dayParts, dayRange, durationLabel, longDay } from "@/lib/booking/time";
import type {
  Barber,
  BookAppointmentResult,
  BookableService,
  BookingSetup,
  ConfirmedBooking,
  DaySlots,
  DetailField,
  FindTimesResult,
  Slot,
} from "@/lib/booking/types";
import { googleCalendarUrl } from "@/lib/opening";
import { addressOneLine, directionsUrl, shop } from "@/lib/shop";

type Props = {
  setup: BookingSetup;
  /** First and last days the owner's Square settings allow booking on. */
  firstDay: string;
  lastDay: string;
};

/** Service, barber, time, details. Each step appears once the one before it is answered. */
export function BookingFlow(props: Props) {
  // Bumping the key throws away all state for "make another booking".
  const [round, setRound] = useState(0);
  return <Flow key={round} {...props} onRestart={() => setRound((r) => r + 1)} />;
}

const ANY = "any";

type Details = Record<DetailField, string>;
const noDetails: Details = { givenName: "", familyName: "", phone: "", email: "", note: "" };
const idle: BookAppointmentResult = { status: "idle" };

function eligibleBarbers(setup: BookingSetup, service: BookableService): Barber[] {
  return service.barberIds.length > 0
    ? setup.barbers.filter((barber) => service.barberIds.includes(barber.id))
    : setup.barbers;
}

/** The barber choice made for the customer, or null when they should pick. */
function presetBarber(setup: BookingSetup, eligible: Barber[]): string | null {
  if (setup.skipBarberChoice) return ANY;
  if (eligible.length === 1) return eligible[0].id;
  return null;
}

function Flow({ setup, firstDay, lastDay, onRestart }: Props & { onRestart: () => void }) {
  const [serviceId, setServiceId] = useState<string | null>(null);
  /** ANY, a barber ID, or null before the customer picks. */
  const [barberChoice, setBarberChoice] = useState<string | null>(null);
  const [weekOf, setWeekOf] = useState(firstDay);
  const [times, setTimes] = useState<{ key: string; result: FindTimesResult } | null>(null);
  const [dayKey, setDayKey] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [details, setDetails] = useState<Details>(noDetails);
  /** Which service, barber and time the last submit was for, so its messages don't outlive a change of time. */
  const [submittedFor, setSubmittedFor] = useState<string | null>(null);
  const latestQuery = useRef("");
  const loadTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const usingPointer = useRef(false);

  const service = setup.services.find((s) => s.id === serviceId) ?? null;
  const eligible = service ? eligibleBarbers(setup, service) : [];
  const showBarberStep = service !== null && presetBarber(setup, eligible) === null;
  const barberId = barberChoice === ANY ? null : barberChoice;
  const queryKey = serviceId && barberChoice ? `${serviceId}|${barberChoice}|${weekOf}` : null;
  const current = times && times.key === queryKey ? times.result : null;
  const weekKeys = Array.from({ length: 7 }, (_, i) => addDays(weekOf, i));
  const days: DaySlots[] = current?.ok ? current.days : weekKeys.map((date) => ({ date, slots: [] }));
  const day = days.find((d) => d.date === dayKey && d.slots.length > 0) ?? null;
  const steps = { barber: 2, time: showBarberStep ? 3 : 2, details: showBarberStep ? 4 : 3 };

  function load(forService: string, choice: string, week: string) {
    const key = `${forService}|${choice}|${week}`;
    latestQuery.current = key;
    // Arrowing through a radio group fires a change per key press. Only search the one they stop on.
    clearTimeout(loadTimer.current);
    loadTimer.current = setTimeout(() => {
      findTimes({ serviceId: forService, barberId: choice === ANY ? null : choice, weekOf: week })
        .catch((): FindTimesResult => ({ ok: false, message: "Couldn't load times. Check your connection and try again." }))
        .then((result) => {
          // A newer search has started since this one; its answer is the one to show.
          if (latestQuery.current !== key) return;
          setTimes({ key, result });
          setDayKey((previous) => {
            if (!result.ok) return null;
            const keep = result.days.find((d) => d.date === previous && d.slots.length > 0);
            return keep?.date ?? result.days.find((d) => d.slots.length > 0)?.date ?? null;
          });
        });
    }, 200);
  }

  /** For buttons that vanish once pressed: keep keyboard focus in the time step instead of losing it. */
  function focusTimeStep() {
    requestAnimationFrame(() => document.getElementById("book-time-title")?.focus());
  }

  function retryTimes() {
    if (!serviceId || !barberChoice) return;
    setTimes(null);
    load(serviceId, barberChoice, weekOf);
    focusTimeStep();
  }

  /** On touch and mouse, bring the next step up. Keyboard users keep their place. */
  function reveal(id: string) {
    if (!usingPointer.current) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (!el || el.getBoundingClientRect().top < window.innerHeight * 0.7) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    });
  }

  function chooseService(id: string) {
    const next = setup.services.find((s) => s.id === id);
    if (!next) return;
    const nextEligible = eligibleBarbers(setup, next);
    // Keep the barber already picked if they also do this service.
    const keep =
      barberChoice === ANY
        ? setup.anyBarber
          ? ANY
          : null
        : nextEligible.find((b) => b.id === barberChoice)?.id ?? null;
    const choice = presetBarber(setup, nextEligible) ?? keep;

    setServiceId(id);
    setBarberChoice(choice);
    setSlot(null);
    setNotice(null);
    if (choice) load(id, choice, weekOf);
    reveal(choice ? "book-time" : "book-barber");
  }

  function chooseBarber(choice: string) {
    setBarberChoice(choice);
    setSlot(null);
    setNotice(null);
    if (serviceId) load(serviceId, choice, weekOf);
    reveal("book-time");
  }

  function changeWeek(week: string) {
    setWeekOf(week);
    setDayKey(null);
    setSlot(null);
    setNotice(null);
    if (serviceId && barberChoice) load(serviceId, barberChoice, week);
  }

  function chooseSlot(next: Slot) {
    setSlot(next);
    setNotice(null);
    reveal("book-details");
  }

  const [state, formAction, submitting] = useActionState(
    async (previous: BookAppointmentResult, formData: FormData): Promise<BookAppointmentResult> => {
      const result = await bookAppointment(previous, formData).catch(
        (): BookAppointmentResult => ({
          status: "error",
          message: `Couldn't reach the booking system. Check your connection, then try again or call ${shop.phone.display}.`,
        }),
      );

      if (result.status === "taken") {
        // Back to the times, refreshed, with the reason shown there.
        startTransition(() => {
          setSlot(null);
          setTimes(null);
          setNotice(result.message);
        });
        if (serviceId && barberChoice) load(serviceId, barberChoice, weekOf);
      }
      return result;
    },
    idle,
  );

  // After a result, put focus where the customer needs to look next.
  useEffect(() => {
    if (state.status === "taken") document.getElementById("book-time-title")?.focus();
    if (state.status === "invalid") document.querySelector<HTMLElement>("#book-details [aria-invalid='true']")?.focus();
  }, [state]);

  const formKey = service && barberChoice && slot ? `${service.id}|${barberChoice}|${slot.startAt}` : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    // Submitting by hand rather than through `action` stops React clearing the form after each attempt.
    event.preventDefault();
    if (submitting) return;
    const formData = new FormData(event.currentTarget);
    setSubmittedFor(formKey);
    startTransition(() => formAction(formData));
  }

  if (state.status === "booked") {
    return <Confirmation booking={state.booking} timeZone={setup.timeZone} onRestart={onRestart} />;
  }

  const forThisForm = submittedFor !== null && submittedFor === formKey;
  const formMessage = forThisForm && (state.status === "invalid" || state.status === "error") ? state.message : null;
  const fieldErrors = forThisForm && state.status === "invalid" ? state.fieldErrors : {};
  const uncertain = forThisForm && state.status === "error" && state.uncertain === true;
  const weekHasTimes = current?.ok === true && current.days.some((d) => d.slots.length > 0);
  const nextWeek = addDays(weekOf, 7);
  const zone = setup.timeZone.split("/").pop()?.replaceAll("_", " ") ?? setup.timeZone;

  return (
    <div
      className="mx-auto grid w-full max-w-site gap-[clamp(44px,6vw,72px)] px-gutter pb-[clamp(48px,7vw,96px)]"
      onPointerDown={() => {
        usingPointer.current = true;
      }}
      onKeyDown={() => {
        usingPointer.current = false;
      }}
    >
      {/* Frozen while a booking is being sent, so the choices can't change under it. */}
      <div inert={submitting} className="grid gap-[clamp(44px,6vw,72px)]">
        <Step id="book-service" number={1} title="Choose a service">
          <div role="radiogroup" aria-labelledby="book-service-title" className="grid gap-3 md:grid-cols-2">
            {setup.services.map((s) => (
              <Choice key={s.id} name="service" checked={serviceId === s.id} onChange={() => chooseService(s.id)}>
                <span className="flex items-baseline justify-between gap-4">
                  <span className="text-[1.2rem] font-semibold">{s.name}</span>
                  <span className="shrink-0 font-semibold text-gold tabular-nums">{s.price}</span>
                </span>
                {s.variant && <span className="block text-chrome">{s.variant}</span>}
                <span className="block text-base text-steel">{durationLabel(s.durationMinutes)}</span>
                {s.description && <span className="mt-1.5 line-clamp-2 block text-base text-chrome">{s.description}</span>}
              </Choice>
            ))}
          </div>
        </Step>

        {showBarberStep && (
          <Step id="book-barber" number={steps.barber} title="Choose a barber">
            <div role="radiogroup" aria-labelledby="book-barber-title" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {setup.anyBarber && (
                <Choice name="barber" checked={barberChoice === ANY} onChange={() => chooseBarber(ANY)}>
                  <span className="block text-[1.2rem] font-semibold">Any barber</span>
                  <span className="block text-base text-steel">Whoever is free at your time</span>
                </Choice>
              )}
              {eligible.map((barber) => (
                <Choice
                  key={barber.id}
                  name="barber"
                  checked={barberChoice === barber.id}
                  onChange={() => chooseBarber(barber.id)}
                >
                  <span className="block text-[1.2rem] font-semibold">{barber.name}</span>
                  {barber.description && (
                    <span className="mt-0.5 line-clamp-2 block text-base text-steel">{barber.description}</span>
                  )}
                </Choice>
              ))}
            </div>
          </Step>
        )}

        {service && barberChoice && (
          <Step id="book-time" number={steps.time} title="Pick a time">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-detail font-medium tabular-nums">{dayRange(weekKeys[0], weekKeys[6])}</p>
              <div className="flex gap-2">
                {/* aria-disabled rather than disabled: a disabled button drops keyboard focus to the page. */}
                <button
                  type="button"
                  className={pagerClass}
                  aria-disabled={weekOf <= firstDay}
                  onClick={() => {
                    if (weekOf > firstDay) changeWeek(weekOf <= addDays(firstDay, 7) ? firstDay : addDays(weekOf, -7));
                  }}
                >
                  <span aria-hidden="true">‹ </span>Earlier
                </button>
                <button
                  type="button"
                  className={pagerClass}
                  aria-disabled={nextWeek > lastDay}
                  onClick={() => {
                    if (nextWeek <= lastDay) changeWeek(nextWeek);
                  }}
                >
                  Later<span aria-hidden="true"> ›</span>
                </button>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Day"
              aria-busy={!current}
              className={`mt-4 grid grid-cols-7 gap-1.5 sm:gap-2 ${current ? "" : "opacity-60"}`}
            >
              {days.map((d) => {
                const parts = dayParts(d.date);
                const empty = d.slots.length === 0;
                return (
                  <label key={d.date} className={`${chipClass} flex-col py-2.5`}>
                    <input
                      type="radio"
                      name="day"
                      className="sr-only"
                      checked={day?.date === d.date}
                      disabled={empty}
                      onChange={() => {
                        setDayKey(d.date);
                        setSlot(null);
                      }}
                    />
                    <span className="text-[0.8rem] font-medium uppercase tracking-[0.06em] text-steel group-has-checked:text-gold">
                      {parts.weekday}
                    </span>
                    <span className="text-[1.25rem] font-semibold tabular-nums">{parts.day}</span>
                    <span className="sr-only">
                      {parts.month}
                      {current?.ok && empty ? ", no times" : ""}
                    </span>
                  </label>
                );
              })}
            </div>

            <div aria-live="polite" className="mt-4 empty:hidden">
              {notice && <p className="text-ember">{notice}</p>}
              {!current && <p className="text-chrome">Finding times…</p>}
              {current && !current.ok && (
                <p className="text-ember">
                  {current.message}{" "}
                  <button type="button" className="text-chrome-hi underline underline-offset-[5px]" onClick={retryTimes}>
                    Try again
                  </button>
                </p>
              )}
              {current?.ok && !weekHasTimes && (
                <p className="text-chrome">
                  No free times this week.{" "}
                  {nextWeek <= lastDay && (
                    <button
                      type="button"
                      className="text-chrome-hi underline underline-offset-[5px]"
                      onClick={() => {
                        changeWeek(nextWeek);
                        focusTimeStep();
                      }}
                    >
                      Try the next week
                    </button>
                  )}
                </p>
              )}
            </div>

            {day && (
              <div
                role="radiogroup"
                aria-label={`Times on ${longDay(day.date)}`}
                className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6"
              >
                {day.slots.map((s) => (
                  <label key={s.startAt} className={`${chipClass} min-h-[52px] font-semibold tabular-nums`}>
                    <input
                      type="radio"
                      name="time"
                      className="sr-only"
                      checked={slot?.startAt === s.startAt}
                      onChange={() => chooseSlot(s)}
                    />
                    {clockTime(s.startAt, setup.timeZone)}
                  </label>
                ))}
              </div>
            )}

            <p className="mt-4 text-base text-steel">Times are {zone} time.</p>
          </Step>
        )}
      </div>

      {service && barberChoice && slot && (
        <Step id="book-details" number={steps.details} title="Your details">
          <form onSubmit={submit} className="grid gap-6">
            <input type="hidden" name="serviceId" value={service.id} />
            <input type="hidden" name="barberId" value={barberId ?? ""} />
            <input type="hidden" name="startAt" value={slot.startAt} />
            {/* Left empty by people, who never see it. */}
            <div aria-hidden="true" className="sr-only">
              <label>
                Website <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
              </label>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                name="givenName"
                label="First name"
                autoComplete="given-name"
                maxLength={60}
                required
                value={details.givenName}
                error={fieldErrors.givenName}
                onValue={(givenName) => setDetails((d) => ({ ...d, givenName }))}
              />
              <Field
                name="familyName"
                label="Last name"
                autoComplete="family-name"
                maxLength={60}
                required
                value={details.familyName}
                error={fieldErrors.familyName}
                onValue={(familyName) => setDetails((d) => ({ ...d, familyName }))}
              />
              <Field
                name="phone"
                label="Mobile"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={20}
                required
                value={details.phone}
                error={fieldErrors.phone}
                onValue={(phone) => setDetails((d) => ({ ...d, phone }))}
              />
              <Field
                name="email"
                label="Email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                value={details.email}
                error={fieldErrors.email}
                onValue={(email) => setDetails((d) => ({ ...d, email }))}
              />
            </div>

            <div>
              <label htmlFor="book-note" className="text-base text-steel">
                Anything the barber should know? <span className="text-steel/80">(optional)</span>
              </label>
              <textarea
                id="book-note"
                name="note"
                rows={3}
                maxLength={500}
                value={details.note}
                onChange={(e) => setDetails((d) => ({ ...d, note: e.target.value }))}
                aria-invalid={fieldErrors.note ? true : undefined}
                aria-describedby={fieldErrors.note ? "book-note-error" : undefined}
                className={`${inputClass} py-3`}
              />
              {fieldErrors.note && (
                <p id="book-note-error" className="mt-1.5 text-base text-ember">
                  {fieldErrors.note}
                </p>
              )}
            </div>

            <dl className="grid gap-x-6 gap-y-2 border-y border-gunmetal py-5 sm:grid-cols-[minmax(96px,160px)_minmax(0,1fr)]">
              <dt className="text-base text-steel">Service</dt>
              <dd className="font-medium">
                {service.name}
                {service.variant && `, ${service.variant}`}
                <span className="text-chrome">
                  {" "}
                  · {durationLabel(service.durationMinutes)} · {service.price}
                </span>
              </dd>
              <dt className="text-base text-steel">Barber</dt>
              <dd className="font-medium">
                {barberId ? (setup.barbers.find((b) => b.id === barberId)?.name ?? "Barber") : "Any barber"}
              </dd>
              <dt className="text-base text-steel">When</dt>
              <dd className="font-medium">
                {longDay(dateKeyAt(slot.startAt, setup.timeZone))}, {clockTime(slot.startAt, setup.timeZone)}
              </dd>
            </dl>

            {setup.cancellationPolicy && (
              <p className="max-w-[62ch] text-base whitespace-pre-line text-chrome">{setup.cancellationPolicy}</p>
            )}

            <div aria-live="polite" className="empty:hidden">
              {formMessage && (
                <p className="text-ember">
                  {formMessage}
                  {state.status === "error" && !uncertain && setup.bookingSiteUrl && (
                    <>
                      {" "}
                      <TextLink href={setup.bookingSiteUrl} external className="text-chrome-hi">
                        Book on Square instead
                      </TextLink>
                    </>
                  )}
                </p>
              )}
            </div>

            <div>
              {uncertain ? (
                <ButtonLink variant="plate" href={`tel:${shop.phone.e164}`}>
                  Call {shop.phone.display}
                </ButtonLink>
              ) : (
                <button type="submit" className={buttonClass("plate", "aria-disabled:opacity-60")} aria-disabled={submitting}>
                  {submitting ? "Booking…" : setup.requiresAcceptance ? "Send booking request" : "Confirm booking"}
                </button>
              )}
            </div>
          </form>
        </Step>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

const chipClass =
  "group flex cursor-pointer items-center justify-center rounded-[3px] border border-gunmetal text-center hover:border-steel has-checked:border-gold has-checked:text-gold has-disabled:cursor-default has-disabled:opacity-35 has-disabled:hover:border-gunmetal has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold";

const pagerClass =
  "min-h-[44px] rounded-[3px] border border-gunmetal px-4 font-semibold text-chrome-hi hover:border-steel aria-disabled:cursor-default aria-disabled:opacity-35 aria-disabled:hover:border-gunmetal";

const inputClass =
  "mt-2 block w-full rounded-[3px] border border-gunmetal bg-black px-4 text-chrome-hi hover:border-steel aria-[invalid=true]:border-ember";

function Step({ id, number, title, children }: { id: string; number: number; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6">
      <h2
        id={`${id}-title`}
        tabIndex={-1}
        className="didone mb-[clamp(16px,2.4vw,28px)] flex items-baseline gap-3.5 text-subheading font-semibold outline-none"
      >
        <span className="font-sans text-base font-semibold not-italic text-gold tabular-nums">{number}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Choice({
  name,
  checked,
  onChange,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label className="group flex cursor-pointer items-start gap-4 rounded-[3px] border border-gunmetal px-5 py-4 hover:border-steel has-checked:border-gold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold">
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} />
      <span
        aria-hidden="true"
        className="mt-[5px] grid size-5 shrink-0 place-items-center rounded-full border border-steel group-has-checked:border-gold"
      >
        <span className="size-2.5 rounded-full bg-gold opacity-0 group-has-checked:opacity-100" />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

function Field({
  name,
  label,
  value,
  error,
  onValue,
  ...input
}: Omit<ComponentProps<"input">, "name" | "value" | "onChange"> & {
  name: DetailField;
  label: string;
  value: string;
  error: string | undefined;
  onValue: (value: string) => void;
}) {
  const id = `book-${name}`;
  return (
    <div>
      <label htmlFor={id} className="text-base text-steel">
        {label}
      </label>
      <input
        id={id}
        name={name}
        value={value}
        onChange={(e) => onValue(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${inputClass} min-h-[52px]`}
        {...input}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-base text-ember">
          {error}
        </p>
      )}
    </div>
  );
}

function Confirmation({
  booking,
  timeZone,
  onRestart,
}: {
  booking: ConfirmedBooking;
  timeZone: string;
  onRestart: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  // The form this replaces held focus; hand it to the result so screen readers announce it.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  const day = longDay(dateKeyAt(booking.startAt, timeZone));
  const time = clockTime(booking.startAt, timeZone);
  const endsAt = new Date(Date.parse(booking.startAt) + booking.durationMinutes * 60_000).toISOString();

  return (
    <section
      aria-labelledby="booked-title"
      className="mx-auto w-full max-w-site px-gutter pb-[clamp(48px,7vw,96px)]"
    >
      <h2 id="booked-title" ref={heading} tabIndex={-1} className="didone text-subheading font-semibold outline-none">
        {booking.pending ? "Request sent" : "You're booked in"}
      </h2>
      <p className="didone mt-1.5 text-date font-extrabold tracking-[-0.015em] text-balance">
        <time className="metal metal-gold" dateTime={booking.startAt}>
          {day}
        </time>
      </p>
      <p className="mt-[clamp(14px,2vw,24px)] text-lede">
        <strong className="font-semibold">{time}</strong>{" "}
        <span className="text-chrome">
          at {shop.address.street}, {shop.address.suburb}
        </span>
      </p>

      <p className="mt-5 max-w-[48ch] text-lede text-chrome">
        {booking.pending
          ? `Thanks ${booking.givenName}. The shop will confirm your booking soon.`
          : `Thanks ${booking.givenName}, see you then.`}
      </p>

      <dl className="mt-7 grid gap-x-6 gap-y-2 border-y border-gunmetal py-5 sm:grid-cols-[minmax(96px,160px)_minmax(0,1fr)]">
        <dt className="text-base text-steel">Service</dt>
        <dd className="font-medium">
          {booking.serviceName} <span className="text-chrome">· {durationLabel(booking.durationMinutes)}</span>
        </dd>
        {booking.barberName && (
          <>
            <dt className="text-base text-steel">Barber</dt>
            <dd className="font-medium">{booking.barberName}</dd>
          </>
        )}
      </dl>

      <p className="mt-5 text-base text-chrome">
        Need to change or cancel? Call <TextLink href={`tel:${shop.phone.e164}`}>{shop.phone.display}</TextLink>.
      </p>

      <div className="mt-[clamp(22px,3vw,36px)] flex flex-wrap gap-3">
        <ButtonLink
          variant="plate"
          href={googleCalendarUrl({ startsAt: booking.startAt, endsAt }, `${booking.serviceName} at ${shop.name}`, addressOneLine)}
          external
        >
          Add to Google Calendar
        </ButtonLink>
        <ButtonLink href={directionsUrl} external>
          Get directions
        </ButtonLink>
        <button type="button" className={buttonClass("outline")} onClick={onRestart}>
          Make another booking
        </button>
      </div>
    </section>
  );
}
