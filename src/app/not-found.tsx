import { type Metadata } from "next";
import Link from "next/link";

import { ArrowIcon } from "~/components/arrow-icon";
import { PageHeader } from "~/components/page-header";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page does not exist on a3.lol.",
};

export default function NotFound() {
  return (
    <main className="shell pt-12 pb-20 sm:pt-20">
      <PageHeader
        eyebrow="404"
        intro={<p>The address is wrong, or the page no longer exists.</p>}
        title="This page made €0."
      />
      <Link className="homepage-button mt-10" href="/">
        Back to a3.lol
        <ArrowIcon direction="internal" />
      </Link>
    </main>
  );
}
