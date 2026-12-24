import type {
  CollegeSlug,
  PublicEvent,
  PublicFacility,
  PublicFacultyMember,
  PublicGalleryItem,
} from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { FilterBar } from "@/components/filter-bar";
import { SafeImage } from "@/components/safe-image";
import { ScreenContainer } from "@/components/screen-container";
import {
  CurvedHero,
  SoftIconWell,
  SoftSurface,
  SoftThemeToggle,
  type SoftTone,
} from "@/components/soft-surface";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useResponsive } from "@/hooks/use-responsive";
import {
  INSTITUTIONAL_PROFILE,
  getPublicColleges,
  getPublicEvents,
  getPublicFacilities,
  getPublicFaculty,
  getPublicGallery,
} from "@/lib/public-data";
import { CoursesScreen } from "./courses-screen";

type TopicIcon =
  | "info"
  | "menu-book"
  | "people-outline"
  | "domain"
  | "event"
  | "photo-library"
  | "location-on"
  | "privacy-tip"
  | "description"
  | "receipt-long";

const TOPICS: Record<
  string,
  {
    title: string;
    summary: string;
    emptyTitle: string;
    emptyDesc: string;
    icon: TopicIcon;
    tone: SoftTone;
  }
> = {
  about: {
    title: "About the Institution",
    summary: "Mission, vision, regulatory approvals, and institutional governance.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc:
      "Official mission, vision, trust details, and verified affiliations will appear here once supplied by DDR Group of Institutions.",
    icon: "info",
    tone: "purple",
  },
  courses: {
    title: "Courses & Programs",
    summary: "Published courses across Paramedical, Nursing, and Physiotherapy.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc:
      "Official course names, durations, intake capacities, and eligibility criteria are awaiting verification.",
    icon: "menu-book",
    tone: "violet",
  },
  faculty: {
    title: "Faculty Directory",
    summary: "Approved public faculty directory across all three constituent colleges.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc: "Only verified, approved faculty profiles will be displayed here.",
    icon: "people-outline",
    tone: "blue",
  },
  facilities: {
    title: "Facilities",
    summary: "Verified classrooms, laboratories, clinical spaces, and campus amenities.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc:
      "No unverified lab, hostel, or equipment claims are displayed until verified by the institution.",
    icon: "domain",
    tone: "teal",
  },
  events: {
    title: "Events & Achievements",
    summary: "Verified campus events, workshops, and institutional milestones.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc: "Only verified campus events and achievements will appear here.",
    icon: "event",
    tone: "gold",
  },
  gallery: {
    title: "Gallery",
    summary: "Owner-supplied, consented campus photographs.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc:
      "Approved campus photographs will appear here once supplied by the institution.",
    icon: "photo-library",
    tone: "coral",
  },
  contact: {
    title: "Contact & Location",
    summary: "Official campus address, phone numbers, email, and office hours.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc:
      "No placeholder addresses, phone numbers, or emails are shown. Verified details will appear once supplied.",
    icon: "location-on",
    tone: "blue",
  },
  privacy: {
    title: "Privacy Policy",
    summary: "How DDR Group of Institutions handles public and portal data.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc:
      "Public browsing requires no login. In Phase 3 development mode, admission enquiry validation runs locally without permanently storing records.",
    icon: "privacy-tip",
    tone: "teal",
  },
  terms: {
    title: "Terms & Conditions",
    summary: "Terms governing public access to institutional information.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc:
      "Approved legal terms supplied by DDR Group of Institutions will be published before launch.",
    icon: "description",
    tone: "violet",
  },
  "fee-policy": {
    title: "Fee Policy",
    summary: "Fee schedules, installment rules, receipts, and refund policies.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc:
      "Online fee payments are not active in the public app. Verified fee workflows belong to later authenticated portal phases.",
    icon: "receipt-long",
    tone: "gold",
  },
};

export function getTopicTitle(topic: string): string {
  return TOPICS[topic]?.title ?? "Information";
}

function FacultyView({ emptyDesc }: { emptyDesc: string }) {
  const { theme, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [query, setQuery] = useState("");
  const faculty: PublicFacultyMember[] = getPublicFaculty();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return faculty.filter((member) => {
      if (selected !== "all" && member.collegeSlug !== selected) return false;
      if (!q) return true;
      return (
        member.fullName.toLowerCase().includes(q) ||
        member.designation.toLowerCase().includes(q) ||
        (member.department?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [faculty, selected, query]);

  return (
    <>
      <SoftSurface variant="pure" radius={24} style={{ padding: 14 }}>
        <FilterBar
          selected={selected}
          onSelect={setSelected}
          query={query}
          onQuery={setQuery}
          placeholder="Search faculty by name or department…"
        />
      </SoftSurface>
      {filtered.length === 0 ? (
        <EmptyState
          icon="people-outline"
          tone="blue"
          title="Information will be updated soon."
          description={emptyDesc}
        />
      ) : (
        <View
          style={{
            flexDirection: isTablet ? "row" : "column",
            flexWrap: isTablet ? "wrap" : "nowrap",
            gap: 14,
          }}
        >
          {filtered.map((member) => (
            <AppCard key={member.id} tone="pure" style={{ width: isTablet ? "48.5%" : "100%", gap: 10 }}>
              {member.photoUrl ? (
                <SafeImage uri={member.photoUrl} alt={member.fullName} height={160} />
              ) : null}
              <CollegeBadge slug={member.collegeSlug} />
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                {member.fullName}
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyMedium") }}>
                {member.designation}
                {member.department ? ` · ${member.department}` : ""}
              </Text>
            </AppCard>
          ))}
        </View>
      )}
    </>
  );
}

function FacilitiesView({ emptyDesc }: { emptyDesc: string }) {
  const { theme, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [query, setQuery] = useState("");
  const facilities: PublicFacility[] = getPublicFacilities();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return facilities.filter((item) => {
      if (selected !== "all" && item.collegeSlug !== "group" && item.collegeSlug !== selected) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [facilities, selected, query]);

  return (
    <>
      <SoftSurface variant="pure" radius={24} style={{ padding: 14 }}>
        <FilterBar
          selected={selected}
          onSelect={setSelected}
          query={query}
          onQuery={setQuery}
          placeholder="Search laboratories or facilities…"
        />
      </SoftSurface>
      {filtered.length === 0 ? (
        <EmptyState
          icon="domain"
          tone="teal"
          title="Information will be updated soon."
          description={emptyDesc}
        />
      ) : (
        <View
          style={{
            flexDirection: isTablet ? "row" : "column",
            flexWrap: isTablet ? "wrap" : "nowrap",
            gap: 14,
          }}
        >
          {filtered.map((item) => (
            <AppCard key={item.id} tone="pure" style={{ width: isTablet ? "48.5%" : "100%", gap: 10 }}>
              {item.imageUrl ? (
                <SafeImage uri={item.imageUrl} alt={item.title} height={160} />
              ) : null}
              <CollegeBadge slug={item.collegeSlug} />
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                {item.title}
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
                {item.description ?? "Information will be updated soon."}
              </Text>
            </AppCard>
          ))}
        </View>
      )}
    </>
  );
}

function EventsView({ emptyDesc }: { emptyDesc: string }) {
  const { theme, soft, font } = useAppTheme();
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [kind, setKind] = useState<"all" | "event" | "achievement">("all");
  const [query, setQuery] = useState("");
  const events: PublicEvent[] = getPublicEvents();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((ev) => {
      if (selected !== "all" && ev.collegeSlug !== "group" && ev.collegeSlug !== selected) {
        return false;
      }
      if (kind !== "all" && ev.kind !== kind) return false;
      if (!q) return true;
      return ev.title.toLowerCase().includes(q) || ev.summary.toLowerCase().includes(q);
    });
  }, [events, selected, kind, query]);

  return (
    <>
      <SoftSurface variant="pure" radius={24} style={{ padding: 14, gap: 12 }}>
        <FilterBar
          selected={selected}
          onSelect={setSelected}
          query={query}
          onQuery={setQuery}
          placeholder="Search events and achievements…"
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(["all", "event", "achievement"] as const).map((option) => {
            const active = kind === option;
            return (
              <Pressable
                key={option}
                onPress={() => setKind(option)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 15,
                  borderRadius: theme.radii.full,
                  backgroundColor: active ? soft.brandViolet : soft.surfaceInset,
                  borderWidth: 1,
                  borderColor: active ? "rgba(255,255,255,0.22)" : soft.borderSubtle,
                  boxShadow: active ? soft.shadowPrimary : undefined,
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    color: active ? "#FFFFFF" : theme.colors.onSurface,
                    fontSize: 12.5,
                    ...font("bodyBold"),
                  }}
                >
                  {option === "all" ? "All" : option === "event" ? "Events" : "Achievements"}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SoftSurface>
      {filtered.length === 0 ? (
        <EmptyState
          icon="event"
          tone="gold"
          title="Information will be updated soon."
          description={emptyDesc}
        />
      ) : (
        filtered.map((ev) => (
          <AppCard key={ev.id} tone="pure" style={{ gap: 10 }}>
            {ev.imageUrl ? <SafeImage uri={ev.imageUrl} alt={ev.title} height={170} /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <CollegeBadge slug={ev.collegeSlug} />
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodySemiBold") }}>
                {ev.kind === "achievement" ? "Achievement" : "Event"}
              </Text>
            </View>
            <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
              {ev.title}
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14, ...font("bodyRegular") }}>
              {ev.summary}
            </Text>
          </AppCard>
        ))
      )}
    </>
  );
}

function GalleryView({ emptyDesc }: { emptyDesc: string }) {
  const { theme, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [query, setQuery] = useState("");
  const items: PublicGalleryItem[] = getPublicGallery();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (selected !== "all" && item.collegeSlug !== "group" && item.collegeSlug !== selected) {
        return false;
      }
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.altText.toLowerCase().includes(q);
    });
  }, [items, selected, query]);

  return (
    <>
      <SoftSurface variant="pure" radius={24} style={{ padding: 14 }}>
        <FilterBar
          selected={selected}
          onSelect={setSelected}
          query={query}
          onQuery={setQuery}
          placeholder="Search campus gallery…"
        />
      </SoftSurface>
      {filtered.length === 0 ? (
        <EmptyState
          icon="photo-library"
          tone="coral"
          title="Information will be updated soon."
          description={emptyDesc}
        />
      ) : (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 14,
          }}
        >
          {filtered.map((item) => (
            <AppCard key={item.id} tone="pure" style={{ width: isTablet ? "48.5%" : "100%", gap: 10 }}>
              <SafeImage uri={item.imageUrl} alt={item.altText} height={190} />
              <CollegeBadge slug={item.collegeSlug} />
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                {item.title}
              </Text>
            </AppCard>
          ))}
        </View>
      )}
    </>
  );
}

function ContactView({ emptyDesc }: { emptyDesc: string }) {
  const { theme, soft, font } = useAppTheme();
  const { contact } = INSTITUTIONAL_PROFILE;
  const hasAnyContact =
    contact.addressLines.length > 0 ||
    contact.phoneNumbers.length > 0 ||
    contact.emails.length > 0 ||
    Boolean(contact.officeHours);

  if (!hasAnyContact) {
    return (
      <EmptyState
        icon="location-on"
        tone="blue"
        title="Information will be updated soon."
        description={emptyDesc}
        actionLabel="Admission Enquiry"
        onAction={() => router.push("/admissions")}
      />
    );
  }

  return (
    <AppCard tone="pure" style={{ gap: 12 }}>
      {contact.addressLines.length > 0 ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyBold") }}>
            Campus Address
          </Text>
          <Text selectable style={{ color: theme.colors.onSurface, fontSize: 15, ...font("bodyRegular") }}>
            {contact.addressLines.join("\n")}
          </Text>
        </View>
      ) : null}
      {contact.phoneNumbers.map((phone) => (
        <Pressable
          key={phone}
          onPress={() => void Linking.openURL(`tel:${phone.replace(/\s+/g, "")}`)}
          accessibilityRole="button"
          style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 }}
        >
          <SoftIconWell icon="phone" tone="teal" size={38} radius={13} />
          <Text style={{ color: soft.brandBlue, fontSize: 15, ...font("bodyBold") }}>
            {phone}
          </Text>
        </Pressable>
      ))}
      {contact.emails.map((email) => (
        <Pressable
          key={email}
          onPress={() => void Linking.openURL(`mailto:${email}`)}
          accessibilityRole="button"
          style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 }}
        >
          <SoftIconWell icon="email" tone="violet" size={38} radius={13} />
          <Text style={{ color: soft.brandBlue, fontSize: 15, ...font("bodyBold") }}>
            {email}
          </Text>
        </Pressable>
      ))}
      {contact.officeHours ? (
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
          Office hours: {contact.officeHours}
        </Text>
      ) : null}
    </AppCard>
  );
}

const SLUG_TO_ICON: Record<CollegeSlug, { icon: "biotech" | "local-hospital" | "accessibility-new"; tone: SoftTone }> = {
  paramedical: { icon: "biotech", tone: "purple" },
  nursing: { icon: "local-hospital", tone: "teal" },
  physiotherapy: { icon: "accessibility-new", tone: "blue" },
};

function AboutView({ emptyDesc }: { emptyDesc: string }) {
  const { theme, font } = useAppTheme();
  const colleges = getPublicColleges();
  const profile = INSTITUTIONAL_PROFILE;
  const hasProfileDetails = Boolean(
    profile.mission || profile.vision || profile.governanceSummary || profile.approvalsSummary,
  );

  return (
    <>
      {hasProfileDetails ? (
        <AppCard tone="pure" style={{ gap: 10 }}>
          {profile.mission ? (
            <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyRegular") }}>
              Mission: {profile.mission}
            </Text>
          ) : null}
          {profile.vision ? (
            <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyRegular") }}>
              Vision: {profile.vision}
            </Text>
          ) : null}
        </AppCard>
      ) : (
        <EmptyState
          icon="info"
          tone="purple"
          title="Information will be updated soon."
          description={emptyDesc}
        />
      )}

      <View style={{ gap: 12 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
          Constituent Colleges
        </Text>
        {colleges.map((c) => {
          const meta = SLUG_TO_ICON[c.slug];
          const accent = theme.college[c.slug];
          return (
            <Pressable
              key={c.slug}
              onPress={() => router.push(`/college/${c.slug}`)}
              accessibilityRole="button"
              style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}
            >
              <AppCard
                tone="pure"
                accentColor={accent.primary}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingTop: 18,
                }}
              >
                <SoftIconWell icon={meta.icon} tone={meta.tone} size={44} radius={14} filled />
                <View style={{ gap: 5, flex: 1 }}>
                  <CollegeBadge slug={c.slug} />
                  <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                    {c.name}
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={22} color={theme.colors.onSurfaceVariant} />
              </AppCard>
            </Pressable>
          );
        })}
      </View>

      <AppButton
        label="Admission Enquiry"
        icon="how-to-reg"
        onPress={() => router.push("/admissions")}
      />
    </>
  );
}

export function DirectoryScreen({ topic }: { topic: string }) {
  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(public)/more");
  };

  if (topic === "courses") {
    return <CoursesScreen />;
  }

  const meta = TOPICS[topic as keyof typeof TOPICS];
  if (!meta) {
    return (
      <ScreenContainer
        hero={
          <CurvedHero
            title="Page Not Found"
            subtitle="This information section does not exist."
            showBack
            onBack={handleBack}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <EmptyState
          icon="info"
          tone="coral"
          title="Page Not Found"
          description="This information section does not exist. Please return to the More menu to browse available public sections."
          actionLabel="Go to More"
          onAction={() => router.replace("/(public)/more")}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      keyboardShouldPersistTaps="handled"
      hero={
        <CurvedHero
          title={meta.title}
          subtitle={meta.summary}
          showBack
          onBack={handleBack}
          eyebrow={<CollegeBadge slug="group" onHero />}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {topic === "about" ? (
          <AboutView emptyDesc={meta.emptyDesc} />
        ) : topic === "faculty" ? (
          <FacultyView emptyDesc={meta.emptyDesc} />
        ) : topic === "facilities" ? (
          <FacilitiesView emptyDesc={meta.emptyDesc} />
        ) : topic === "events" ? (
          <EventsView emptyDesc={meta.emptyDesc} />
        ) : topic === "gallery" ? (
          <GalleryView emptyDesc={meta.emptyDesc} />
        ) : topic === "contact" ? (
          <ContactView emptyDesc={meta.emptyDesc} />
        ) : (
          <EmptyState
            icon={meta.icon}
            tone={meta.tone}
            title={meta.emptyTitle}
            description={meta.emptyDesc}
          />
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
