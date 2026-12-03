import { HugeiconsIcon, type HugeiconsIconProps } from "@hugeicons/react";

/**
 * The one way to draw an icon (DESIGN.md › Icons). Hugeicons stroke-rounded
 * set from `@hugeicons/core-free-icons`, at 20px with a 1.8 stroke by default.
 * Decorative unless you pass `aria-label`, in which case it is announced.
 *
 *   import { LockIcon } from "@hugeicons/core-free-icons";
 *   <Icon icon={LockIcon} />
 */
export function Icon({ size = 20, strokeWidth = 1.8, ...props }: HugeiconsIconProps) {
  const labelled = Boolean(props["aria-label"]);
  return (
    <HugeiconsIcon
      size={size}
      strokeWidth={strokeWidth}
      aria-hidden={labelled ? undefined : true}
      role={labelled ? "img" : undefined}
      focusable="false"
      {...props}
    />
  );
}
