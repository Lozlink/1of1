import { Section } from "@/components/section";
import type { Service } from "@/lib/shop";

export function PriceList({ services }: { services: Service[] }) {
  return (
    <Section id="services" title="Cuts and prices">
      <ul>
        {services.map((service) => (
          <li
            key={service.name}
            className="flex items-baseline gap-3 border-t border-gunmetal py-3.5 text-[clamp(1.15rem,1.8vw,1.4rem)] font-medium last:border-b"
          >
            <span>{service.name}</span>
            <span className="flex-1 -translate-y-1 border-b border-dotted border-steel" />
            <span className="text-gold tabular-nums">{service.price}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
