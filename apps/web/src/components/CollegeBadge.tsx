import type { CollegeSlug } from "@ddr/contracts";

const STYLES: Record<CollegeSlug | "group", { label: string; className: string }> = {
  paramedical: {
    label: "Paramedical",
    className: "bg-paramedical-container text-on-paramedical-container",
  },
  nursing: {
    label: "Nursing",
    className: "bg-nursing-container text-on-nursing-container",
  },
  physiotherapy: {
    label: "Physiotherapy",
    className: "bg-physio-container text-on-physio-container",
  },
  group: {
    label: "All Colleges",
    className: "bg-accent-container text-on-accent-container",
  },
};

export function CollegeBadge({ slug }: { slug: CollegeSlug | "group" }) {
  const meta = STYLES[slug];
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-white/55 px-3 py-1 text-xs font-semibold shadow-sm ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}
