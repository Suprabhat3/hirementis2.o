import "./stand-in.css";

import type { CSSProperties } from "react";

import { ART, type ArtDefinition, type ArtName } from "./manifest";

/**
 * A generated clay illustration (docs/assets/). Always decorative: the text
 * next to it carries the meaning, so it has an empty alt.
 *
 * Animated assets use <picture> so people who turn motion off get the still
 * poster from the browser itself, with no script.
 */
export function Illustration({
  name,
  className = "",
  loading,
}: {
  name: ArtName;
  className?: string;
  loading?: "eager" | "lazy";
}) {
  const art: ArtDefinition = ART[name];
  const base = `/illustrations/${art.folder}/${name}`;
  const box = { width: art.width, height: art.height };

  if (!art.ready) return <StandIn variant={art.standIn} className={className} style={{ aspectRatio: `${art.width} / ${art.height}`, maxWidth: art.width }} />;

  if (art.motion === "still") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- hand-made 1×/2× files; nothing for next/image to optimise
      <img src={`${base}.webp`} srcSet={`${base}.webp 1x, ${base}@2x.webp 2x`} alt="" decoding="async" loading={loading} className={`h-auto w-full ${className}`} style={{ maxWidth: art.width }} {...box} />
    );
  }

  return (
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcSet={`${base}-poster.webp`} />
      <img src={`${base}.webp`} alt="" decoding="async" loading={loading} className={`h-auto w-full ${className}`} style={{ maxWidth: art.width }} {...box} />
    </picture>
  );
}

/**
 * Geometric clay stand-in: stones in a pressed groove, drawn from the design
 * tokens. Honest shapes, not a fake picture, so it can ship as-is.
 */
function StandIn({
  variant,
  className,
  style,
}: {
  variant: ArtDefinition["standIn"];
  className: string;
  style: CSSProperties;
}) {
  return (
    <div aria-hidden="true" className={`hm-art hm-art-${variant} w-full ${className}`} style={style}>
      <span className="hm-art-groove">
        <span className="hm-art-stone" />
        <span className="hm-art-stone" />
        <span className="hm-art-stone" />
      </span>
    </div>
  );
}
