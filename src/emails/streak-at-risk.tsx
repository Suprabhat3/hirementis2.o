import { Body, Container, Head, Heading, Html, Link, Preview, Text } from "react-email";

/** The streak-at-risk reminder (docs/PHASE_6_PLAN.md § 4.5). Plain and short, no guilt. */
export function StreakAtRiskEmail({
  streak,
  freezes,
  next,
  unsubscribeUrl,
}: {
  streak: number;
  freezes: number;
  next: { title: string; url: string };
  unsubscribeUrl: string;
}) {
  const heading = `Your ${streak}-day streak ends tonight`;
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>One task today keeps it going.</Preview>
      <Body style={{ backgroundColor: "#ffffff", color: "#11241d" }}>
        <Container>
          <Heading>{heading}</Heading>
          <Text>Finish one task before midnight to keep it going. Next up on your roadmap:</Text>
          <Text style={{ fontWeight: 700 }}>
            <Link href={next.url}>{next.title}</Link>
          </Text>
          {freezes ? (
            <Text>
              If today doesn’t work out, {freezes === 1 ? "your streak freeze" : "one of your streak freezes"} will cover
              it.
            </Text>
          ) : null}
          <Text style={{ fontSize: 13, color: "#52665e" }}>
            You get this when a streak is about to end, at most once a day.{" "}
            <Link href={unsubscribeUrl}>Stop streak reminders</Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
