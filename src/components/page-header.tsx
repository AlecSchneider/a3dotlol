import { type ReactNode } from "react";

export function PageHeader({
  eyebrow,
  intro,
  title,
}: {
  eyebrow: string;
  intro?: ReactNode;
  title: string;
}) {
  return (
    <header>
      <p className="text-sm text-[var(--text-muted)]">{eyebrow}</p>
      <h1 className="mt-3 text-[clamp(2.25rem,9vw,4rem)] leading-[1.05] font-semibold tracking-[-0.04em]">
        {title}
      </h1>
      {intro ? (
        <div className="mt-6 max-w-2xl space-y-2 leading-7 text-[var(--text-subtle)]">
          {intro}
        </div>
      ) : null}
    </header>
  );
}
