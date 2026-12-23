import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-outline-variant bg-surface-container-low">
      <div className="mx-auto grid max-w-[1280px] gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <h2 className="text-base font-bold text-on-surface">DDR Group of Institutions</h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            Unified public portal for DDR Paramedical College, DDR College of Nursing, and DDR
            College of Physiotherapy.
          </p>
          <p className="mt-3 rounded-md border border-dashed border-outline bg-surface-container-lowest p-3 text-xs text-on-surface-variant">
            Official address, phone numbers, email, and accreditation details will appear here
            once verified and published.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-on-surface">Three Colleges</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/colleges/paramedical">
                DDR Paramedical College
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/colleges/nursing">
                DDR College of Nursing
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/colleges/physiotherapy">
                DDR College of Physiotherapy
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-on-surface">Campus Information</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/about">
                About &amp; Governance
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/courses">
                Courses
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/faculty">
                Faculty Profiles
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/facilities">
                Infrastructure &amp; Facilities
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/notices">
                Notices &amp; Announcements
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/events">
                Events &amp; Achievements
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/gallery">
                Gallery
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-on-surface">Admissions &amp; Policies</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/admissions">
                Admission Enquiry
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/contact">
                Contact &amp; Location
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/privacy">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/terms">
                Terms &amp; Conditions
              </Link>
            </li>
            <li>
              <Link className="text-on-surface-variant hover:text-primary" href="/fee-policy">
                Fee Policy
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-outline-variant/60 px-4 py-4 text-center text-xs text-on-surface-variant">
        © {new Date().getFullYear()} DDR Group of Institutions · Public Website (Development
        Preview — Authenticated portals are scheduled for later phases)
      </div>
    </footer>
  );
}
