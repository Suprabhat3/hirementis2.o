import { CONTENT_SCHEMA_VERSION, type ResumeContent } from "./content";

/*
 * A realistic, made-up resume: template cards in the New resume dialog are
 * rendered from it, and scripts/resume-smoke.ts checks every template with it.
 * It deliberately includes "₹", "€" and accented names, which need the
 * extended font files.
 */

const origin = { from: "user" as const, ref: null };

export const SAMPLE_CONTENT: ResumeContent = {
  schema: CONTENT_SCHEMA_VERSION,
  basics: {
    name: "Ananya Rao",
    headline: "Backend engineer · Go, PostgreSQL, distributed systems",
    email: "ananya.rao@example.com",
    phone: "+91 98765 43210",
    location: "Bengaluru, India",
    links: [
      { id: "sample-link-1", label: "LinkedIn", url: "linkedin.com/in/ananya-rao" },
      { id: "sample-link-2", label: "GitHub", url: "github.com/ananyarao" },
    ],
  },
  summary:
    "Backend engineer with two years of building payment and ledger services. Focused on correct money movement, clear APIs and an on-call rotation that stays quiet.",
  sections: [
    {
      id: "sample-experience",
      kind: "experience",
      title: "Experience",
      hidden: false,
      items: [
        {
          id: "sample-exp-1",
          origin,
          hidden: false,
          title: "Software Engineer, Payments",
          company: "Kirana Pay",
          location: "Bengaluru",
          start: "2024-07",
          end: null,
          current: true,
          bullets: [
            { id: "sample-b-1", text: "Rebuilt the payout retry service in Go, cutting failed merchant settlements from 2.1% to 0.4% across ₹1.2 cr in daily volume." },
            { id: "sample-b-2", text: "Designed an idempotency layer on PostgreSQL advisory locks so duplicate UPI callbacks never double-credit a ledger." },
            { id: "sample-b-3", text: "Led the migration of 14 cron jobs to a queue-based scheduler, removing three recurring on-call alerts." },
          ],
        },
        {
          id: "sample-exp-2",
          origin,
          hidden: false,
          title: "Backend Intern",
          company: "Northwind Logistics",
          location: "Remote",
          start: "2023-06",
          end: "2023-12",
          current: false,
          bullets: [
            { id: "sample-b-4", text: "Built a shipment-tracking API used by four partner apps, serving 2,000 requests per minute at peak." },
            { id: "sample-b-5", text: "Added contract tests that caught two breaking schema changes before release." },
          ],
        },
      ],
    },
    {
      id: "sample-projects",
      kind: "projects",
      title: "Projects",
      hidden: false,
      items: [
        {
          id: "sample-proj-1",
          origin,
          hidden: false,
          name: "Ledgerline",
          url: "github.com/ananyarao/ledgerline",
          techStack: ["Go", "PostgreSQL", "Docker"],
          bullets: [
            { id: "sample-b-6", text: "Double-entry ledger library with multi-currency support (₹, €, $) and property-based tests for balance invariants." },
          ],
        },
      ],
    },
    {
      id: "sample-education",
      kind: "education",
      title: "Education",
      hidden: false,
      items: [
        {
          id: "sample-edu-1",
          origin,
          hidden: false,
          institution: "RV College of Engineering",
          degree: "B.E.",
          field: "Computer Science",
          start: "2020-08",
          end: "2024-06",
          grade: "CGPA 8.7 / 10",
          bullets: [],
        },
      ],
    },
    {
      id: "sample-skills",
      kind: "skills",
      title: "Skills",
      hidden: false,
      groups: [
        { id: "sample-g-1", label: "Languages", skills: ["Go", "TypeScript", "SQL", "Python"] },
        { id: "sample-g-2", label: "Systems", skills: ["PostgreSQL", "Redis", "Kafka", "Docker", "AWS"] },
      ],
    },
    {
      id: "sample-custom",
      kind: "custom",
      title: "Achievements",
      hidden: false,
      items: [
        {
          id: "sample-cus-1",
          origin,
          hidden: false,
          heading: "Open-source contributor",
          subheading: "go-money",
          date: "2024",
          bullets: [
            { id: "sample-b-7", text: "Fixed rounding for €-denominated splits; reviewed and merged by maintainers Zoë Martín and Łukasz Wójcik." },
          ],
        },
      ],
    },
  ],
};
