"use client";

import { GraduationCap, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/colleges", label: "Colleges" },
  { href: "/courses", label: "Courses" },
  { href: "/faculty", label: "Faculty" },
  { href: "/notices", label: "Notices" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-outline-variant bg-surface-container-lowest">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="flex min-h-[44px] items-center gap-2.5 rounded-md pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary text-on-primary">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-bold text-on-surface">DDR Group</span>
            <span className="text-[11px] font-medium text-on-surface-variant">
              of Institutions
            </span>
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[44px] items-center rounded-md px-3 text-sm font-semibold transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active
                    ? "bg-accent-container text-on-accent-container"
                    : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            href="/login"
            className="hidden min-h-[44px] items-center justify-center rounded-md border border-outline-variant bg-surface-container-low px-3.5 text-sm font-semibold text-on-surface transition-colors duration-120 hover:bg-surface-container sm:inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Login
          </Link>
          <Link
            href="/admissions"
            className="hidden min-h-[44px] items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary transition-colors duration-120 hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:inline-flex"
          >
            Admission Enquiry
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-outline-variant bg-surface-container-lowest text-on-surface lg:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile navigation"
          className="border-t border-outline-variant bg-surface-container-lowest px-4 py-3 lg:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`flex min-h-[44px] items-center rounded-md px-3 text-sm font-semibold ${
                    active
                      ? "bg-accent-container text-on-accent-container"
                      : "text-on-surface hover:bg-surface-container-low"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/facilities"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[44px] items-center rounded-md px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-low"
            >
              Facilities
            </Link>
            <Link
              href="/events"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[44px] items-center rounded-md px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-low"
            >
              Events
            </Link>
            <Link
              href="/gallery"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[44px] items-center rounded-md px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-low"
            >
              Gallery
            </Link>
            <Link
              href="/login"
              onClick={() => setMenuOpen(false)}
              className="mt-2 flex min-h-[44px] items-center justify-center rounded-md border border-outline-variant bg-surface-container-low px-4 text-sm font-semibold text-on-surface"
            >
              Login to Your Account
            </Link>
            <Link
              href="/admissions"
              onClick={() => setMenuOpen(false)}
              className="mt-2 flex min-h-[44px] items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary"
            >
              Admission Enquiry
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
