import { CollegeSlugSchema, type CollegeSlug } from "@ddr/contracts";
import type { Metadata } from "next";
import { EnquiryForm } from "@/components/EnquiryForm";
import { PageHeader } from "@/components/StatusState";

export const metadata: Metadata = {
  title: "Admission Enquiry",
  description:
    "Submit an admission enquiry for DDR Paramedical College, DDR College of Nursing, or DDR College of Physiotherapy.",
};

export default async function AdmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ college?: string }>;
}) {
  const sp = await searchParams;
  const parsed = CollegeSlugSchema.safeParse(sp.college);
  const defaultCollege: CollegeSlug | undefined = parsed.success ? parsed.data : undefined;

  return (
    <div>
      <PageHeader
        title="Admission Enquiry"
        description="Have questions about Paramedical, Nursing, or Physiotherapy programs? Submit your details below."
      />
      <div className="mx-auto grid max-w-[1280px] gap-8 px-4 py-12 sm:px-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <EnquiryForm defaultCollege={defaultCollege} />
        </div>
        <aside className="space-y-4">
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-card">
            <h2 className="text-lg font-semibold text-on-surface">Before you apply</h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              Official admission dates, fee structures, seat intake, and required documents will
              be published here once supplied by the institution.
            </p>
          </div>
          <div className="rounded-lg border border-dashed border-outline bg-surface-container-low p-6">
            <h3 className="text-sm font-semibold text-on-surface">No online fee collection here</h3>
            <p className="mt-1 text-xs text-on-surface-variant">
              This public enquiry form does not collect any payment. Verified online payments
              (Razorpay) are restricted to the authenticated student portal (Phase 8).
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
