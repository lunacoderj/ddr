import { Clock, Mail, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
import { ElevatedCard, SoftIconWell } from "@/components/SoftUi";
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

  const items = [
    {
      title: "Campus Address",
      value: contact.addressLines.length > 0 ? contact.addressLines.join(", ") : "Pending official address",
      Icon: MapPin,
      tone: "purple" as const,
    },
    {
      title: "Phone",
      value: contact.phoneNumbers.length > 0 ? contact.phoneNumbers.join(", ") : "Pending official number",
      Icon: Phone,
      tone: "teal" as const,
    },
    {
      title: "Email",
      value: contact.emails.length > 0 ? contact.emails.join(", ") : "Pending official email",
      Icon: Mail,
      tone: "blue" as const,
    },
    {
      title: "Office Hours",
      value: contact.officeHours ?? "Pending official timings",
      Icon: Clock,
      tone: "amber" as const,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Contact & Location"
        description="Official addresses, phone numbers, email addresses, and visiting hours for DDR Group of Institutions."
      />
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-12 sm:px-6 lg:py-16">
        {!hasAny ? (
          <EmptyState
            title="Contact details awaiting official verification"
            description="No placeholder phone numbers, street addresses, or emails are published. Verified institutional contact information will appear here once supplied by the owner."
            actionLabel="Admission Enquiry"
            actionHref="/admissions"
          />
        ) : null}

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(({ title, value, Icon, tone }) => (
            <ElevatedCard key={title} accentTone={tone} interactive>
              <SoftIconWell tone={tone}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </SoftIconWell>
              <h2 className="mt-4 text-base font-bold text-on-surface">{title}</h2>
              <p className="mt-1.5 text-sm leading-6 text-on-surface-variant">{value}</p>
            </ElevatedCard>
          ))}
        </div>

        <section className="soft-inset rounded-[24px] p-10 text-center">
          <h2 className="text-lg font-bold text-on-surface">Campus Map</h2>
          <p className="mx-auto mt-1.5 max-w-lg text-sm leading-6 text-on-surface-variant">
            An interactive map or directions link will be embedded once verified campus
            coordinates are supplied.
          </p>
        </section>
      </div>
    </div>
  );
}
