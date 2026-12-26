import Link from "next/link";
import { type ReactNode } from "react";

import { ArrowIcon } from "~/components/arrow-icon";
import { ConvexClientProvider } from "~/components/convex-client-provider";
import { EmailSignupForm } from "~/components/email-signup-form";
import { GoalRuler } from "~/components/goal-ruler";
import { JsonLd } from "~/components/json-ld";
import {
  earnedEuros,
  formatEuros,
  goalEuros,
  otherApps,
  projects,
} from "~/lib/ledger";
import { links, youtubeChannelHref } from "~/lib/links";
import { homeJsonLd } from "~/lib/seo";

export default function HomePage() {
  return (
    <main className="shell">
      <JsonLd data={homeJsonLd} />

      <section
        aria-labelledby="hero-title"
        className="pt-10 pb-16 sm:pt-16 sm:pb-24"
      >
        <h1
          className="text-[clamp(2.5rem,12vw,4.5rem)] leading-[1.02] font-semibold tracking-[-0.04em] sm:text-[clamp(3rem,8vw,6rem)]"
          id="hero-title"
        >
          <span className="block">Vibe coding</span>{" "}
          <span className="block sm:inline">my way to</span>{" "}
          <span className="block sm:inline">{formatEuros(goalEuros)}.</span>
        </h1>
        <p className="mt-6 leading-7 text-[var(--text-subtle)] sm:text-lg">
          I&apos;m Alec Schneider. I build apps live on YouTube, in German,
          aiming to earn {formatEuros(goalEuros)} from them.
        </p>
        <div className="mt-6 flex flex-col items-start gap-x-8 gap-y-2 sm:flex-row sm:items-center">
          <Link
            className="homepage-button"
            data-analytics-cta="youtube_live"
            data-analytics-placement="hero"
            href={youtubeChannelHref}
            rel="noreferrer"
            target="_blank"
          >
            Watch on YouTube
            <ArrowIcon />
          </Link>
          <Link
            className="inline-flex min-h-11 items-center gap-2 underline decoration-white/40 underline-offset-4 transition-colors hover:text-[var(--signal)] hover:decoration-[var(--signal)]"
            data-analytics-cta="challenge_details"
            data-analytics-placement="hero"
            href="/about"
          >
            The €100k app challenge
            <ArrowIcon direction="internal" />
          </Link>
        </div>

        <GoalRuler />
      </section>

      <HomeSection
        id="ledger"
        intro={`What each project has earned toward ${formatEuros(goalEuros)}.`}
        title="The ledger"
      >
        <table className="w-full text-left">
          <caption className="sr-only">Earnings per project</caption>
          <thead className="text-[13px] text-[var(--text-muted)]">
            <tr className="border-b border-[var(--control-border)]">
              <th className="w-12 pb-3 font-normal sm:w-16" scope="col">
                No.
              </th>
              <th className="pb-3 font-normal" scope="col">
                Project
              </th>
              <th className="pb-3 text-right font-normal" scope="col">
                Earned
              </th>
            </tr>
          </thead>
          <tbody>
            {projects.map((project, index) => (
              <tr
                className="border-b border-[var(--surface-border)] align-baseline"
                key={project.name}
              >
                <td className="py-4 text-sm text-[var(--text-muted)]">
                  {String(index + 1).padStart(2, "0")}
                </td>
                <th className="py-4 pr-4 font-normal" scope="row">
                  {project.href ? (
                    <Link
                      className="inline-flex min-h-11 items-center gap-2 text-lg font-semibold transition-colors hover:text-[var(--signal)] sm:text-xl"
                      data-analytics-placement="navigation"
                      href={project.href}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {project.name}
                      <ArrowIcon />
                    </Link>
                  ) : (
                    <span className="inline-flex min-h-11 items-center text-lg font-semibold sm:text-xl">
                      {project.name}
                    </span>
                  )}
                  {project.note ? (
                    <span className="block text-sm text-[var(--text-muted)]">
                      {project.note}
                    </span>
                  ) : null}
                </th>
                <td className="py-4 text-right text-lg sm:text-xl">
                  {formatEuros(project.earnedEuros)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="align-baseline">
              <td />
              <th className="py-5 font-normal" scope="row">
                Total
              </th>
              <td className="py-5 text-right text-lg font-semibold sm:text-xl">
                <span className="border-b-4 border-double border-[var(--text-primary)] pb-1">
                  {formatEuros(earnedEuros)}
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </HomeSection>

      <HomeSection
        id="other-apps"
        intro="More of my apps, beyond the ledger."
        title="Other apps"
      >
        <ul className="grid gap-8">
          {otherApps.map((app) => (
            <li
              className="relative border-l-4 border-[var(--control-border)] py-1 pl-5 transition-colors hover:border-[var(--signal)] sm:pl-6"
              key={app.href}
            >
              <h3>
                {/* The link's ::after covers the row, so all of it is tappable. */}
                <a
                  className="inline-flex min-h-11 items-center gap-2 text-xl font-semibold tracking-[-0.03em] transition-colors after:absolute after:inset-0 hover:text-[var(--signal)] sm:text-3xl"
                  data-analytics-placement="navigation"
                  href={app.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  {app.name}
                  <ArrowIcon />
                </a>
              </h3>
              <p className="mt-1 leading-7 text-[var(--text-subtle)]">
                {app.description}
              </p>
            </li>
          ))}
        </ul>
      </HomeSection>

      <HomeSection id="blog" title="Blog">
        <Link
          className="-my-2 block py-2 text-2xl leading-tight font-semibold tracking-[-0.03em] transition-colors hover:text-[var(--signal)] sm:text-4xl"
          href="/stack"
        >
          My Vibe Coding{" "}
          <span className="whitespace-nowrap">
            Stack{" "}
            <ArrowIcon
              className="inline-block size-6 align-baseline sm:size-7"
              direction="internal"
            />
          </span>
        </Link>
        <p className="mt-4 leading-7 text-[var(--text-subtle)]">
          The tools behind a3.lol, from operating system to analytics.
        </p>
      </HomeSection>

      <HomeSection id="links" title="Links">
        <nav
          aria-labelledby="links-title"
          className="grid grid-cols-2 gap-x-6 border-t border-[var(--surface-border)] sm:gap-x-12"
        >
          {links.map((link) => (
            <Link
              className="flex min-h-14 items-center justify-between gap-2 border-b border-[var(--surface-border)] text-[var(--text-subtle)] transition-colors hover:border-[var(--signal)] hover:text-[var(--signal)]"
              href={link.href}
              key={link.label}
              rel={link.external ? "noreferrer" : undefined}
              target={link.external ? "_blank" : undefined}
            >
              {link.label}
              <ArrowIcon direction={link.external ? "external" : "internal"} />
            </Link>
          ))}
        </nav>
      </HomeSection>

      <ConvexClientProvider>
        <EmailSignupForm />
      </ConvexClientProvider>
    </main>
  );
}

function HomeSection({
  children,
  id,
  intro,
  title,
}: {
  children: ReactNode;
  id: string;
  intro?: string;
  title: string;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="split border-t border-[var(--surface-border)] py-14 sm:py-20"
      id={id}
    >
      <div>
        <h2
          className="text-2xl font-semibold tracking-[-0.03em]"
          id={`${id}-title`}
        >
          {title}
        </h2>
        {intro ? (
          <p className="mt-3 max-w-sm text-sm leading-6 text-[var(--text-subtle)]">
            {intro}
          </p>
        ) : null}
      </div>
      <div>{children}</div>
    </section>
  );
}
