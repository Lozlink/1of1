import { Section } from "@/components/section";
import { instagramUrl, shop, tiktokUrl } from "@/lib/shop";

const accounts = [
  { platform: "Instagram", handle: `@${shop.socials.instagram}`, href: instagramUrl },
  { platform: "TikTok", handle: `@${shop.socials.tiktok}`, href: tiktokUrl },
];

export function Socials() {
  return (
    <Section id="follow" title="Follow the shop">
      <div className="grid gap-x-[clamp(24px,5vw,72px)] gap-y-7 sm:grid-cols-2">
        {accounts.map((account) => (
          <a key={account.platform} href={account.href} target="_blank" rel="noopener" className="group block">
            <span className="block text-base text-steel group-hover:text-chrome-hi">{account.platform}</span>
            {/* Plain face and no underline: people type these, and an underline hides the underscore. */}
            <span className="block text-handle font-semibold wrap-anywhere group-hover:text-gold">
              {account.handle}
            </span>
          </a>
        ))}
      </div>
    </Section>
  );
}
