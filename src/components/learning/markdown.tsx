import { JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";

const codeFace = JetBrains_Mono({ variable: "--f-code", subsets: ["latin"], weight: "500", display: "swap" });

function httpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export function OutboundLink({ href, children }: { href: string; children: ReactNode }) {
  const safeHref = httpUrl(href);
  return safeHref ? (
    <a className="quiet-link wrap-anywhere" href={safeHref} target="_blank" rel="noopener noreferrer">{children}</a>
  ) : <span className="wrap-anywhere">{children}</span>;
}

/**
 * `headingLevel` is the level markdown h1/h2 render at; h3 and deeper go one
 * below. Use 2 where the markdown sits directly under the page h1, and the
 * default 3 where it sits under a section h2, so headings never skip a level.
 */
export function Markdown({ children, headingLevel = 3 }: { children: string; headingLevel?: 2 | 3 }) {
  const Top = headingLevel === 2 ? "h2" : "h3";
  const Sub = headingLevel === 2 ? "h3" : "h4";
  return (
    <div className={`${codeFace.variable} min-w-0 space-y-3 leading-relaxed wrap-anywhere text-ink-2`}>
      <ReactMarkdown
        skipHtml
        disallowedElements={["img"]}
        components={{
          a: ({ href, children }) => href ? <OutboundLink href={href}>{children}</OutboundLink> : <span>{children}</span>,
          h1: ({ children }) => <Top className="mt-5 text-lede leading-snug font-bold text-ink">{children}</Top>,
          h2: ({ children }) => <Top className="mt-5 text-lede leading-snug font-bold text-ink">{children}</Top>,
          h3: ({ children }) => <Sub className="mt-5 font-bold text-ink">{children}</Sub>,
          h4: ({ children }) => <Sub className="mt-5 font-bold text-ink">{children}</Sub>,
          h5: ({ children }) => <Sub className="mt-5 font-bold text-ink">{children}</Sub>,
          h6: ({ children }) => <Sub className="mt-5 font-bold text-ink">{children}</Sub>,
          ul: ({ children }) => <ul className="list-disc space-y-1 pl-5 marker:text-ink-3">{children}</ul>,
          ol: ({ children, start }) => <ol start={start} className="list-decimal space-y-1 pl-5 marker:text-ink-3">{children}</ol>,
          blockquote: ({ children }) => <blockquote className="space-y-2 rounded-well bg-paper-tint px-4 py-3">{children}</blockquote>,
          pre: ({ children }) => (
            <pre tabIndex={0} className="max-w-full overflow-x-auto rounded-well bg-stage px-4 py-3 text-meta leading-relaxed text-on-dark [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-inherit">{children}</pre>
          ),
          code: ({ className, children }) => (
            <code className={`${className ?? ""} rounded bg-sunken px-1 font-[family-name:var(--f-code)] text-[0.875em] text-pine-ink`}>{children}</code>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
