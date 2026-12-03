import type { ReactNode } from "react";

/** A titled block of the page, on the site's measure and gutters. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const titleId = `${id}-title`;

  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className="mx-auto w-full max-w-site px-gutter pt-[clamp(24px,3.5vw,48px)] pb-[clamp(40px,6vw,80px)]"
    >
      <h2 id={titleId} className="didone mb-[clamp(20px,3vw,36px)] text-heading font-bold">
        <span className="metal">{title}</span>
      </h2>
      {children}
    </section>
  );
}
