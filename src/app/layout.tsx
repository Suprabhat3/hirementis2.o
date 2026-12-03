import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Onest } from "next/font/google";
import "./globals.css";

// Display face: things you look at (headings, scores). See docs/DESIGN.md › Typography.
const display = Bricolage_Grotesque({
  variable: "--f-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
});

// Body face: things you read or press.
const body = Onest({
  variable: "--f-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "HireMentis · Master your interview before it happens",
    template: "%s · HireMentis",
  },
  description:
    "Your resume becomes a learning path. Finish it and earn a live AI mock interview with instant feedback.",
};

export const viewport: Viewport = {
  themeColor: "#e4ece6",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
