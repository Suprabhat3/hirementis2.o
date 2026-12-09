import { Body, Container, Head, Heading, Html, Link, Preview, Text } from "react-email";

/** Sent once when an interview feedback report is written (docs/PHASE_8_PLAN.md § 1). */
export function ReportReadyEmail({
  title,
  score,
  verdict,
  firstFix,
  url,
}: {
  title: string;
  score: string;
  verdict: string;
  firstFix: string | null;
  url: string;
}) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>{`${score}/10 · ${verdict}. Here’s what to work on next.`}</Preview>
      <Body style={{ backgroundColor: "#ffffff", color: "#11241d" }}>
        <Container>
          <Heading>Your interview report is ready</Heading>
          <Text>
            {title}: <strong>{score}/10 · {verdict}</strong>
          </Text>
          {firstFix ? <Text>First thing to work on: {firstFix}</Text> : null}
          <Text style={{ fontWeight: 700 }}>
            <Link href={url}>Open your report</Link>
          </Text>
          <Text style={{ fontSize: 13, color: "#52665e" }}>
            You get this once after each mock interview you finish on HireMentis.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
