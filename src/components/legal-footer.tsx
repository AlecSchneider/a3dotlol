import Link from "next/link";

const legalLinks = [
  { href: "/contact", label: "contact" },
  { href: "/support", label: "support" },
  { href: "/privacy", label: "privacy" },
  { href: "/cookies", label: "cookies & storage" },
  { href: "/impressum", label: "impressum" },
];

export function LegalFooter() {
  return (
    <footer className="border-t border-[var(--surface-border)] py-6 text-[13px] text-[var(--text-muted)]">
      <div className="shell flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <p>Alec Schneider Solutions</p>
        <nav aria-label="Legal and support" className="flex flex-wrap gap-x-6">
          {legalLinks.map((link) => (
            <Link
              className="inline-flex min-h-11 items-center transition-colors hover:text-[var(--signal)]"
              href={link.href}
              key={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
