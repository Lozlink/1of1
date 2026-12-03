import type { ReactNode } from "react";
import { TextLink } from "@/components/links";
import { Section } from "@/components/section";
import { addressLines, directionsUrl, formatTradingDay, shop } from "@/lib/shop";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid items-baseline gap-x-6 gap-y-1 border-t border-gunmetal py-[18px] last:border-b sm:grid-cols-[minmax(96px,220px)_minmax(0,1fr)]">
      <dt className="text-base text-steel">{label}</dt>
      <dd className="text-detail font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}

export function ShopDetails() {
  return (
    <Section id="visit" title="Find the shop">
      <dl className="grid">
        <Row label="Address">
          {addressLines[0]}
          <br />
          {addressLines[1]}
          <span className="mt-1.5 block text-base font-normal text-chrome">
            <TextLink href={directionsUrl} external>
              Get directions in Google Maps
            </TextLink>
          </span>
        </Row>

        <Row label="Phone">
          <TextLink href={`tel:${shop.phone.e164}`}>{shop.phone.display}</TextLink>
        </Row>

        <Row label="Email">
          <TextLink href={`mailto:${shop.email}`}>{shop.email}</TextLink>
        </Row>

        <Row label="Hours">
          {shop.hours.length > 0 ? (
            <table className="border-collapse tabular-nums">
              <tbody>
                {shop.hours.map((day) => (
                  <tr key={day.day}>
                    <th scope="row" className="py-0.5 pr-7 text-left font-medium">
                      {day.day}
                    </th>
                    <td className="py-0.5 font-normal text-chrome">{formatTradingDay(day)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            "Call or message the shop for opening hours."
          )}
        </Row>
      </dl>
    </Section>
  );
}
