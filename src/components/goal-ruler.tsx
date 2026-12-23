import { earnedEuros, formatEuros, goalEuros } from "~/lib/ledger";

// One tick per €1,000, drawn as three paths so the markup stays small.
const thousands = Array.from({ length: 101 }, (_, index) => index);

function tickPath(include: (thousand: number) => boolean, height: number) {
  return thousands
    .filter(include)
    .map((thousand) => `M${thousand * 10} 0V${height}`)
    .join("");
}

const majorTicks = tickPath((thousand) => thousand % 10 === 0, 64);
const middleTicks = tickPath((thousand) => thousand % 10 === 5, 40);
const fineTicks = tickPath((thousand) => thousand % 5 !== 0, 24);
const scaleLabels = thousands.filter((thousand) => thousand % 10 === 0);

// Two six-figure amounts must fit side by side at 320px.
const amountClass =
  "block text-[clamp(1.75rem,9vw,2rem)] leading-none font-semibold tracking-[-0.04em] sm:text-[clamp(2rem,6vw,3.5rem)]";

export function GoalRuler({ earned = earnedEuros }: { earned?: number }) {
  const progress = Math.min(earned / goalEuros, 1) * 100;
  const remaining = formatEuros(Math.max(goalEuros - earned, 0));

  return (
    <figure className="mt-14 sm:mt-16">
      <figcaption className="flex items-end justify-between gap-6">
        <p>
          <span className={`${amountClass} text-[var(--signal)]`}>
            {formatEuros(earned)}
          </span>{" "}
          <span className="mt-2 block text-sm text-[var(--text-subtle)]">
            earned so far
          </span>
        </p>
        <p className="text-right">
          <span className={amountClass}>{formatEuros(goalEuros)}</span>{" "}
          <span className="mt-2 block text-sm text-[var(--text-subtle)]">
            the goal
          </span>
        </p>
      </figcaption>

      <div className="relative mt-7">
        <span
          aria-hidden="true"
          className="ruler-cursor absolute inset-y-0 w-1 bg-[var(--signal)]"
          style={{ left: `min(${progress}%, 100% - 0.25rem)` }}
        />
        {progress > 50 ? (
          // Too little room is left after the marker, so the label precedes it.
          <p
            className="pr-3 pb-3 text-right text-[13px] leading-5 text-[var(--text-subtle)]"
            style={{ marginRight: `${100 - progress}%` }}
          >
            {remaining} to go
          </p>
        ) : (
          <p
            className="flex items-center pb-3 pl-3 text-[13px] leading-5 text-[var(--text-subtle)]"
            style={{ marginLeft: `${progress}%` }}
          >
            <DimensionArrow className="-mr-2" />
            <span aria-hidden="true" className="h-px flex-1 bg-white/40" />
            <span className="px-3 whitespace-nowrap">{remaining} to go</span>
            <span aria-hidden="true" className="h-px flex-1 bg-white/40" />
            <DimensionArrow className="-ml-2 rotate-180" />
          </p>
        )}
        <svg
          aria-hidden="true"
          className="block h-12 w-full overflow-visible sm:h-16"
          fill="none"
          preserveAspectRatio="none"
          viewBox="0 0 1000 64"
        >
          <path
            className="stroke-white/70"
            d={`M0 0H1000${majorTicks}`}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className="stroke-white/50"
            d={middleTicks}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className="stroke-white/30 max-sm:hidden"
            d={fineTicks}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>

      <div
        aria-hidden="true"
        className="relative mt-2 h-5 text-[13px] leading-5 text-[var(--text-muted)]"
      >
        {scaleLabels.map((thousand) => (
          <span
            className={`absolute ${
              thousand === 0
                ? "left-0"
                : thousand === 100
                  ? "right-0"
                  : "-translate-x-1/2"
            } ${thousand % 50 === 0 ? "" : "max-sm:hidden"}`}
            key={thousand}
            style={
              thousand > 0 && thousand < 100
                ? { left: `${thousand}%` }
                : undefined
            }
          >
            {thousand === 0 ? "0" : `${thousand}k`}
          </span>
        ))}
      </div>
    </figure>
  );
}

function DimensionArrow({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      className={`h-2.5 w-2 shrink-0 stroke-white/70 ${className}`}
      fill="none"
      viewBox="0 0 8 10"
    >
      <path d="M7 1 1 5l6 4" />
    </svg>
  );
}
