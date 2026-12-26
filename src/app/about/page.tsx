import Link from "next/link";

import { JsonLd } from "~/components/json-ld";
import { LegalPage } from "~/components/legal-page";
import { youtubeHref } from "~/lib/links";
import { aboutJsonLd, createPageMetadata } from "~/lib/seo";

export const metadata = createPageMetadata({
  title: "About Alec Schneider and the €100k App Challenge",
  description:
    "Meet Alec Schneider and follow the challenge to build and grow vibe-coded apps live on YouTube toward €100,000 in revenue.",
  path: "/about",
});

export default function AboutPage() {
  return (
    <LegalPage eyebrow="The Project" title="Hi, I am Alec">
      <JsonLd data={aboutJsonLd} />
      <section>
        <h2>Background</h2>
        <p>
          I&apos;ve worked in tech for the last 10 years, including before AI
          and vibe coding. I started my journey at Uber in San Francisco as an
          intern, then spent the next 6 years at Palantir in New York City.
        </p>
        <p>
          Before becoming a full-time vibe coder, I helped a good friend start{" "}
          <a href="https://outtake.ai" rel="noreferrer" target="_blank">
            Outtake
          </a>
          , which is doing really well.
        </p>
      </section>

      <section>
        <h2>The challenge</h2>
        <p>
          On this website and on YouTube in my live stream, I am challenging
          myself to make €100,000 from vibe-coded apps. I started with the first
          project of building this website, and now I will build more and more
          projects to start generating revenue.
        </p>
        <p>
          The home page has the earnings ledger and{" "}
          <Link href="/#other-apps">my other apps</Link>.
        </p>
      </section>

      <section>
        <h2>Follow along</h2>
        <p>
          If you understand German and want to follow along on the journey, feel
          free to{" "}
          <Link href={youtubeHref} rel="noreferrer" target="_blank">
            subscribe to me on YouTube
          </Link>
          .
        </p>
      </section>
    </LegalPage>
  );
}
