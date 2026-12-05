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

export function Markdown({ children }: { children: string }) {
  return (
    <div className={`${codeFace.variable} min-w-0 space-y-3 leading-relaxed wrap-anywhere text-ink-2`}>
      <ReactMarkdown
        skipHtml
        disallowedElements={["img"]}
        components={{
          a: ({ href, children }) => href ? <OutboundLink href={href}>{children}</OutboundLink> : <span>{children}</span>,
          h1: ({ children }) => <h3 className="mt-5 text-lg leading-snug font-bold text-ink">{children}</h3>,
          h2: ({ children }) => <h3 className="mt-5 text-lg leading-snug font-bold text-ink">{children}</h3>,
          h3: ({ children }) => <h4 className="mt-5 font-bold text-ink">{children}</h4>,
          ul: ({ children }) => <ul className="list-disc space-y-1 pl-5 marker:text-ink-3">{children}</ul>,
          ol: ({ children, start }) => <ol start={start} className="list-decimal space-y-1 pl-5 marker:text-ink-3">{children}</ol>,
          blockquote: ({ children }) => <blockquote className="space-y-2 rounded-well bg-paper-tint px-4 py-3">{children}</blockquote>,
          pre: ({ children }) => (
            <pre tabIndex={0} className="max-w-full overflow-x-auto rounded-well bg-stage px-4 py-3 text-sm leading-relaxed text-on-dark [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-inherit">{children}</pre>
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
