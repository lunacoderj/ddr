"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { DdrLogoMark, softButtonClasses } from "./SoftUi";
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
    <header className="soft-header sticky top-0 z-40">
      <div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="flex min-h-[44px] shrink-0 items-center gap-3 rounded-2xl pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <DdrLogoMark />
          <span className="flex flex-col leading-tight">
            <span className="whitespace-nowrap text-sm font-bold tracking-tight text-on-surface">
              DDR Group
            </span>
            <span className="whitespace-nowrap text-[11px] font-medium text-on-surface-variant">
              of Institutions
            </span>
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="soft-inset hidden items-center gap-0.5 rounded-full p-1 lg:flex xl:gap-1"
        >
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[40px] items-center whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold transition-all duration-150 xl:px-3.5 xl:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active
                    ? "soft-btn-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <div className="hidden items-center gap-2 sm:flex">
            <Link
              href="/login"
              className={softButtonClasses("secondary", "md")}
            >
              Login
            </Link>
            <Link
              href="/admissions"
              className={softButtonClasses("primary", "md")}
            >
              <span className="xl:hidden">Enquire</span>
              <span className="hidden xl:inline">Admission Enquiry</span>
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="soft-btn-secondary inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl lg:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
          className="border-t border-outline-variant/60 bg-surface-container-lowest/95 px-4 py-4 backdrop-blur-md lg:hidden"
        >
          <div className="flex flex-col gap-1.5">
            {NAV_LINKS.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`flex min-h-[44px] items-center rounded-2xl px-4 text-sm font-semibold transition-all ${
                    active
                      ? "soft-btn-primary"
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
              className="flex min-h-[44px] items-center rounded-2xl px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low"
            >
              Facilities
            </Link>
            <Link
              href="/events"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[44px] items-center rounded-2xl px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low"
            >
              Events
            </Link>
            <Link
              href="/gallery"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[44px] items-center rounded-2xl px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low"
            >
              Gallery
            </Link>
            <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-outline-variant/60 pt-3">
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                className={softButtonClasses("secondary", "md")}
              >
                Login
              </Link>
              <Link
                href="/admissions"
                onClick={() => setMenuOpen(false)}
                className={softButtonClasses("primary", "md")}
              >
                Enquire
              </Link>
            </div>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
