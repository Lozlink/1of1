import type { ComponentProps } from "react";

type AnchorProps = ComponentProps<"a"> & {
  /** Opens in a new tab. Use for links that leave the site. */
  external?: boolean;
};

function anchorProps({ external, ...props }: AnchorProps): ComponentProps<"a"> {
  return external ? { target: "_blank", rel: "noopener", ...props } : props;
}

const buttonBase =
  "inline-flex min-h-[52px] items-center justify-center rounded-[3px] border px-[26px] text-[1.0625rem] font-semibold max-sm:flex-[1_1_100%]";

const buttonVariants = {
  outline: "border-chrome text-chrome-hi hover:border-chrome-hi hover:bg-gunmetal",
  plate:
    "border-transparent bg-linear-to-b from-white via-[#dce0e5] to-[#a3aab4] text-black hover:via-[#edeff2] hover:to-[#bfc5cd]",
};

export type ButtonVariant = keyof typeof buttonVariants;

/** Button look for anything clickable: anchors, next/link and <button>. */
export function buttonClass(variant: ButtonVariant = "outline", className = ""): string {
  return `${buttonBase} ${buttonVariants[variant]} ${className}`;
}

export function ButtonLink({
  variant = "outline",
  className = "",
  ...props
}: AnchorProps & { variant?: ButtonVariant }) {
  return <a className={buttonClass(variant, className)} {...anchorProps(props)} />;
}

export function TextLink({ className = "", ...props }: AnchorProps) {
  return (
    <a
      className={`underline decoration-steel decoration-1 underline-offset-[5px] hover:decoration-chrome-hi ${className}`}
      {...anchorProps(props)}
    />
  );
}
