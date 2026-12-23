import { ScrollView, Text, View } from "react-native";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { useAppTheme } from "@/hooks/use-app-theme";

const TOPICS: Record<
  string,
  { title: string; summary: string; emptyTitle: string; emptyDesc: string; icon: "info" | "menu-book" | "people-outline" | "domain" | "event" | "photo-library" | "location-on" | "privacy-tip" | "description" | "receipt-long" }
> = {
  about: {
    title: "About & Governance",
    summary: "Mission, vision, regulatory approvals, and institutional governance.",
    emptyTitle: "Institutional profile awaiting publication",
    emptyDesc:
      "Official mission, vision, trust details, and verified university affiliations will appear here once supplied by the owner.",
    icon: "info",
  },
  courses: {
    title: "Courses & Programs",
    summary: "Published courses across Paramedical, Nursing, and Physiotherapy.",
    emptyTitle: "No published courses yet",
    emptyDesc:
      "Official course names, durations, intake capacities, and eligibility criteria are awaiting verification.",
    icon: "menu-book",
  },
  faculty: {
    title: "Faculty Profiles",
    summary: "Approved public faculty directory.",
    emptyTitle: "Faculty directory awaiting publication",
    emptyDesc: "Only verified, approved faculty profiles will be displayed here.",
    icon: "people-outline",
  },
  facilities: {
    title: "Infrastructure & Facilities",
    summary: "Verified classrooms, labs, clinical spaces, and campus amenities.",
    emptyTitle: "Facilities information pending",
    emptyDesc:
      "No unverified lab, hostel, or equipment claims are displayed until verified by the institution.",
    icon: "domain",
  },
  events: {
    title: "Events & Achievements",
    summary: "Verified campus events, workshops, and milestones.",
    emptyTitle: "No events published yet",
    emptyDesc: "Only verified campus events and achievements will appear here.",
    icon: "event",
  },
  gallery: {
    title: "Campus Gallery",
    summary: "Owner-supplied, consented campus photographs.",
    emptyTitle: "No gallery media yet",
    emptyDesc:
      "Approved photographs will appear here via Cloudflare R2 storage in later phases.",
    icon: "photo-library",
  },
  contact: {
    title: "Contact & Location",
    summary: "Official campus address, phone numbers, email, and office hours.",
    emptyTitle: "Contact details pending verification",
    emptyDesc:
      "No placeholder addresses, phone numbers, or emails are shown. Verified details will appear once supplied.",
    icon: "location-on",
  },
  privacy: {
    title: "Privacy Policy",
    summary: "How DDR Group of Institutions handles public and portal data.",
    emptyTitle: "Official Privacy Policy awaiting approval",
    emptyDesc:
      "Public browsing requires no login. In Phase 3 dev mode, enquiry validation happens locally without storing records in a production database.",
    icon: "privacy-tip",
  },
  terms: {
    title: "Terms & Conditions",
    summary: "Terms governing public access to institutional information.",
    emptyTitle: "Official Terms awaiting approval",
    emptyDesc:
      "Approved legal terms supplied by DDR Group of Institutions will be published before launch.",
    icon: "description",
  },
  "fee-policy": {
    title: "Fee Policy",
    summary: "Fee schedules, installment rules, receipts, and refund policies.",
    emptyTitle: "Official Fee Policy awaiting publication",
    emptyDesc:
      "Online fee payments are not active in the public app. Verified Razorpay payments launch in Phase 8 inside authenticated portals.",
    icon: "receipt-long",
  },
};

export function getTopicTitle(topic: string): string {
  return TOPICS[topic]?.title ?? "Information";
}

export function DirectoryScreen({ topic }: { topic: string }) {
  const { theme } = useAppTheme();
  const meta = TOPICS[topic] ?? {
    title: "Page Not Found",
    summary: "This information section does not exist.",
    emptyTitle: "Section unavailable",
    emptyDesc: "Please return to the More menu to browse available public sections.",
    icon: "info" as const,
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        padding: theme.spacing.mobilePageMargin,
        gap: theme.spacing.gutterMd,
        paddingBottom: 32,
      }}
    >
      <AppCard tone="low">
        <View style={{ gap: 4 }}>
          <Text
            style={{
              color: theme.colors.onSurface,
              fontSize: theme.typography.titleLg.fontSize,
              fontWeight: "700",
            }}
          >
            {meta.title}
          </Text>
          <Text
            style={{
              color: theme.colors.onSurfaceVariant,
              fontSize: theme.typography.bodyMd.fontSize,
            }}
          >
            {meta.summary}
          </Text>
        </View>
      </AppCard>
      <EmptyState icon={meta.icon} title={meta.emptyTitle} description={meta.emptyDesc} />
    </ScrollView>
  );
}
