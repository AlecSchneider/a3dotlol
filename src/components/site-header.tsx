"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navLinks = [
  { href: "/about", label: "about" },
  { href: "/stack", label: "stack" },
  { href: "/contact", label: "contact" },
];

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="border-b border-[var(--surface-border)]">
      <div className="shell flex h-18 items-center justify-between">
        <Link
          aria-current={pathname === "/" ? "page" : undefined}
          className="inline-flex min-h-11 items-center text-lg font-semibold tracking-tight"
          href="/"
        >
          <span>
            a<span className="text-[var(--signal)]">3</span>.lol
          </span>
        </Link>
        <nav aria-label="Main" className="-mr-2 flex sm:-mr-4">
          {navLinks.map((link) => (
            <Link
              aria-current={pathname === link.href ? "page" : undefined}
              className="inline-flex min-h-11 items-center px-2 text-sm text-[var(--text-subtle)] decoration-[var(--signal)] decoration-2 underline-offset-8 transition-colors hover:text-[var(--signal)] aria-[current=page]:text-[var(--text-primary)] aria-[current=page]:underline sm:px-4"
              href={link.href}
              key={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
