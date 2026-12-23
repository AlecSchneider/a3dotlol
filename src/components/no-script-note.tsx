export function NoScriptNote() {
  return (
    <noscript>
      <p className="mb-5 text-sm leading-6 text-[var(--text-primary)]">
        Forms need JavaScript. Without it, please email{" "}
        <a className="underline underline-offset-4" href="mailto:alec@a3.lol">
          alec@a3.lol
        </a>
        .
      </p>
    </noscript>
  );
}
