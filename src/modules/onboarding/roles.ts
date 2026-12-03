/**
 * Popular target roles shown in the role search box. Tech first, then a few
 * common roles from other fields. Anyone can still type a role that isn't here.
 * `also` holds other words people search with ("sde", "ui", "ml").
 */
export type PopularRole = { name: string; also?: string[] };

export const ROLE_GROUPS: { label: string; roles: PopularRole[] }[] = [
  {
    label: "Tech",
    roles: [
      { name: "Frontend developer", also: ["web", "react", "ui developer", "javascript"] },
      { name: "Backend developer", also: ["api", "server", "node", "java", "python"] },
      { name: "Full-stack developer", also: ["fullstack", "web", "mern"] },
      { name: "Software engineer", also: ["sde", "swe", "programmer", "developer"] },
      { name: "Mobile app developer", also: ["android", "ios", "flutter", "react native"] },
      { name: "Data analyst", also: ["excel", "sql", "power bi", "tableau", "analytics"] },
      { name: "Data scientist", also: ["ml", "statistics", "python"] },
      { name: "Data engineer", also: ["etl", "pipelines", "spark"] },
      { name: "Machine learning engineer", also: ["ml", "ai", "deep learning"] },
      { name: "DevOps engineer", also: ["sre", "cloud", "ci/cd", "kubernetes"] },
      { name: "Cloud engineer", also: ["aws", "azure", "gcp"] },
      { name: "QA engineer", also: ["tester", "testing", "automation", "sdet"] },
      { name: "Cybersecurity analyst", also: ["security", "soc", "infosec"] },
      { name: "UI/UX designer", also: ["product designer", "ux", "ui", "figma"] },
      { name: "Product manager", also: ["pm", "product owner"] },
      { name: "Business analyst", also: ["ba", "requirements"] },
    ],
  },
  {
    label: "Other fields",
    roles: [
      { name: "Digital marketing specialist", also: ["seo", "social media", "marketing"] },
      { name: "Sales executive", also: ["business development", "bde", "sales"] },
      { name: "Financial analyst", also: ["finance", "accounting", "ca"] },
      { name: "HR executive", also: ["human resources", "recruiter", "talent"] },
      { name: "Customer success manager", also: ["support", "account manager"] },
      { name: "Content writer", also: ["copywriter", "writing", "editor"] },
      { name: "Operations manager", also: ["operations", "supply chain", "logistics"] },
      { name: "Teacher", also: ["educator", "tutor", "trainer"] },
    ],
  },
];

export const POPULAR_ROLES = ROLE_GROUPS.flatMap((group) => group.roles);

const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Roles matching what was typed, best first: names that start with it, then
 * names containing it, then matches on another word for the role.
 */
export function matchRoles(query: string, limit = 8): PopularRole[] {
  const q = normalize(query);
  if (!q) return [];
  const scored = POPULAR_ROLES.map((role) => {
    const name = normalize(role.name);
    let score = 0;
    if (name.startsWith(q)) score = 3;
    else if (name.split(/[\s/-]/).some((word) => word.startsWith(q))) score = 2;
    else if (name.includes(q) || role.also?.some((word) => word.startsWith(q) || word.includes(` ${q}`))) score = 1;
    return { role, score };
  });
  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.role);
}

/** The popular role with this name, ignoring case, so "data analyst" becomes "Data analyst". */
export function findPopularRole(value: string) {
  const q = normalize(value);
  return POPULAR_ROLES.find((role) => normalize(role.name) === q);
}
