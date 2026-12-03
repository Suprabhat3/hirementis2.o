import Image from "next/image";
import Link from "next/link";

/**
 * The HireMentis mark + wordmark from the design team (public/brand).
 * `tone="dark"` is for Stage Pine surfaces only. With `collapse`, phones
 * narrower than 420px get the square app icon instead of the wordmark.
 */
export function Logo({
  tone = "light",
  height = 30,
  href = "/",
  collapse = false,
}: {
  tone?: "light" | "dark";
  height?: number;
  href?: string;
  collapse?: boolean;
}) {
  // The wordmark artwork is 456 × 80.
  const width = Math.round((height * 456) / 80);
  return (
    <Link href={href} aria-label="HireMentis home" className="inline-flex shrink-0 items-center rounded-chip">
      <Image
        src={tone === "dark" ? "/brand/hirementis-logo-inverse.svg" : "/brand/hirementis-logo.svg"}
        alt=""
        width={width}
        height={height}
        priority
        unoptimized
        className={collapse ? "hidden min-[420px]:block" : undefined}
      />
      {collapse ? (
        <Image
          src="/brand/hirementis-nav-icon.svg"
          alt=""
          width={40}
          height={40}
          priority
          unoptimized
          className="min-[420px]:hidden"
        />
      ) : null}
    </Link>
  );
}
