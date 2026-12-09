import { Body, Container, Head, Heading, Html, Preview, Text } from "react-email";

export const authCodeLifetimeMinutes = 5;

export function AuthCodeEmail({
  code,
  purpose,
}: {
  code: string;
  purpose: "verification" | "password-reset";
}) {
  const heading = purpose === "verification" ? "Verify your email" : "Reset your password";

  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>{heading} on HireMentis</Preview>
      <Body style={{ backgroundColor: "#ffffff", color: "#11241d" }}>
        <Container>
          <Heading>{heading}</Heading>
          <Text>Enter this code on HireMentis within {authCodeLifetimeMinutes} minutes.</Text>
          <Text style={{ fontSize: 24, fontWeight: 700, letterSpacing: "0.2em" }}>
            {code}
          </Text>
          <Text>If you didn’t request this code, you can ignore this email.</Text>
        </Container>
      </Body>
    </Html>
  );
}

export function WelcomeEmail() {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>Welcome to HireMentis</Preview>
      <Body style={{ backgroundColor: "#ffffff", color: "#11241d" }}>
        <Container>
          <Heading>Welcome to HireMentis</Heading>
          <Text>Your account is ready. Sign in to start preparing for your next role.</Text>
        </Container>
      </Body>
    </Html>
  );
}
