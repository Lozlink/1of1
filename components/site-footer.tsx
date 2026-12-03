import { addressOneLine, shop } from "@/lib/shop";

export function SiteFooter() {
  return (
    <footer className="border-t border-gunmetal pt-7 pb-11 text-base text-chrome">
      <div className="mx-auto flex w-full max-w-site flex-wrap justify-between gap-x-10 gap-y-3 px-gutter">
        <p>&copy; {shop.name}</p>
        <address className="not-italic">
          {addressOneLine}
          <br />
          {shop.phone.display}
        </address>
      </div>
    </footer>
  );
}
