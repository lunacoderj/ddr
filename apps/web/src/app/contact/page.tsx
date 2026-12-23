import { Clock, Mail, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/StatusState";
import { INSTITUTIONAL_PROFILE } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Contact & Location",
  description: "Official contact details and campus location for DDR Group of Institutions.",
};

export default function ContactPage() {
  const { contact } = INSTITUTIONAL_PROFILE;
  const hasAny =
    contact.addressLines.length > 0 ||
    contact.phoneNumbers.length > 0 ||
    contact.emails.length > 0 ||
    Boolean(contact.officeHours);

  return (
    <div>
      <PageHeader
        title="Contact & Location"
        description="Official addresses, phone numbers, email addresses, and visiting hours for DDR Group of Institutions."
      />
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-12 sm:px-6">
        {!hasAny ? (
          <EmptyState
            title="Contact details awaiting official verification"
            description="No placeholder phone numbers, street addresses, or emails are published. Verified institutional contact information will appear here once supplied by the owner."
            actionLabel="Admission Enquiry"
            actionHref="/admissions"
          />
        ) : null}

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6">
            <MapPin className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-on-surface">Campus Address</h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              {contact.addressLines.length > 0
                ? contact.addressLines.join(", ")
                : "Pending official address"}
            </p>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6">
            <Phone className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-on-surface">Phone</h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              {contact.phoneNumbers.length > 0
                ? contact.phoneNumbers.join(", ")
                : "Pending official number"}
            </p>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6">
            <Mail className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-on-surface">Email</h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              {contact.emails.length > 0
                ? contact.emails.join(", ")
                : "Pending official email"}
            </p>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6">
            <Clock className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-on-surface">Office Hours</h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              {contact.officeHours ?? "Pending official timings"}
            </p>
          </div>
        </div>

        <section className="rounded-lg border border-dashed border-outline bg-surface-container-low p-8 text-center">
          <h2 className="text-base font-semibold text-on-surface">Campus Map</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            An interactive map or directions link will be embedded once verified campus
            coordinates are supplied.
          </p>
        </section>
      </div>
    </div>
  );
}
