import { type ReactNode } from "react";

import { PageHeader } from "~/components/page-header";

export function LegalPage({
  children,
  eyebrow,
  intro,
  lang,
  title,
}: {
  children: ReactNode;
  eyebrow: string;
  intro?: ReactNode;
  // Pages written in another language than the site's `en` root, e.g. German.
  lang?: string;
  title: string;
}) {
  return (
    <main className="shell pt-12 pb-20 sm:pt-20" lang={lang}>
      <PageHeader eyebrow={eyebrow} intro={intro} title={title} />
      <div className="legal-copy mt-12 sm:mt-16">{children}</div>
    </main>
  );
}
