import { Hero } from "@/components/marketing/hero";
import { SiteNav } from "@/components/marketing/site-nav";

/**
 * Marketing home. This round ships the nav and hero only; the sections after
 * the first viewport are deferred (see .impeccable/surfaces/src-app-page-tsx.md).
 */
export default function Home() {
  return (
    <>
      <SiteNav />
      <main>
        <Hero />
      </main>
    </>
  );
}
