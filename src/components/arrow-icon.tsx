const paths = {
  external: "M4 12 12 4M5 4h7v7",
  internal: "M2 8h12M9 3l5 5-5 5",
};

export function ArrowIcon({
  className = "size-4",
  direction = "external",
}: {
  className?: string;
  direction?: keyof typeof paths;
}) {
  return (
    <svg
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      viewBox="0 0 16 16"
    >
      <path d={paths[direction]} />
    </svg>
  );
}
