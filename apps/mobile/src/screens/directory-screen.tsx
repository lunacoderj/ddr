import type {
  CollegeSlug,
  PublicEvent,
  PublicFacility,
  PublicFacultyMember,
  PublicGalleryItem,
} from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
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
import { ErrorState, LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useResponsive } from "@/hooks/use-responsive";
import { publicApi, type FacultyFilterOptions } from "@/lib/public-api";
import {
  INSTITUTIONAL_PROFILE,
  getPublicColleges,
  getPublicFacilities,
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
    summary: "Public academic faculty profiles across all three constituent colleges (non-login).",
    emptyTitle: "Information will be updated soon.",
    emptyDesc: "Only verified, approved faculty profiles will be displayed here.",
    icon: "people-outline",
    tone: "blue",
  },
  facilities: {
    title: "Facilities",
    summary: "Verified classrooms, laboratories, clinical spaces, and campus amenities.",
    emptyTitle: "Facilities directory not yet available via API",
    emptyDesc:
      "No public facilities API endpoint is active yet. Verified facility and laboratory listings will appear here once published and connected.",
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
    emptyTitle: "Gallery available inside College & Course pages",
    emptyDesc:
      "A standalone public gallery API is not available yet. Open any College or Course page to view its published photographs.",
    icon: "photo-library",
    tone: "coral",
  },
  contact: {
    title: "Contact & Location",
    summary: "Official campus address, phone numbers, email, and office hours.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc:
      "Open a constituent college page for college-specific contact details once published.",
    icon: "location-on",
    tone: "blue",
  },
  privacy: {
    title: "Privacy Policy",
    summary: "How DDR Group of Institutions handles public and portal data.",
    emptyTitle: "Information will be updated soon.",
    emptyDesc:
      "Public browsing requires no login. Authenticated sessions strictly respect role- and college-based privacy boundaries.",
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
      "Online fee payments are not active in the public app. Verified fee workflows belong to authenticated student and accountant portals.",
    icon: "receipt-long",
    tone: "gold",
  },
};

export function getTopicTitle(topic: string): string {
  return TOPICS[topic]?.title ?? "Information";
}

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const { theme, soft, font } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{
        minHeight: 40,
        paddingHorizontal: 13,
        borderRadius: theme.radii.full,
        backgroundColor: active ? soft.brandViolet : soft.surfaceInset,
        borderWidth: 1,
        borderColor: active ? "rgba(255,255,255,0.22)" : soft.borderSubtle,
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          color: active ? "#FFFFFF" : theme.colors.onSurface,
          fontSize: 12,
          ...font("bodyBold"),
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function FacultyView({ emptyDesc }: { emptyDesc: string }) {
  const { theme, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [courseId, setCourseId] = useState<string>("");
  const [academicYearId, setAcademicYearId] = useState<string>("");
  const [subjectId, setSubjectId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<FacultyFilterOptions>({
    courses: [],
    academicYears: [],
    subjects: [],
  });
  const [faculty, setFaculty] = useState<PublicFacultyMember[]>([]);
  const [loading, setLoading] = useState(publicApi.isBackendConfigured);
  const [error, setError] = useState<string | null>(null);

  const loadFilters = useCallback(async () => {
    if (!publicApi.isBackendConfigured) return;
    try {
      const opts = await publicApi.fetchFacultyFilterOptions(
        selected === "all" ? undefined : selected,
      );
      setFilters(opts);
    } catch {
      // Keep existing filter options cleanly without blocking directory load
    }
  }, [selected]);

  const loadFaculty = useCallback(async () => {
    if (!publicApi.isBackendConfigured) {
      setFaculty([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await publicApi.fetchFaculty({
        collegeSlug: selected === "all" ? undefined : selected,
        courseId: courseId || undefined,
        academicYearId: academicYearId || undefined,
        subjectId: subjectId || undefined,
        search: query.trim() || undefined,
        limit: 50,
      });
      setFaculty(data);
    } catch {
      setError("Unable to load the public faculty directory right now. Please retry.");
    } finally {
      setLoading(false);
    }
  }, [selected, courseId, academicYearId, subjectId, query]);

  useEffect(() => {
    setCourseId("");
    setSubjectId("");
    void loadFilters();
  }, [selected, loadFilters]);

  useEffect(() => {
    void loadFaculty();
  }, [loadFaculty]);

  const availableSubjects = useMemo(
    () => filters.subjects.filter((s) => !courseId || s.courseId === courseId),
    [filters.subjects, courseId],
  );

  return (
    <>
      <SoftSurface variant="pure" radius={24} style={{ padding: 14, gap: 10 }}>
        <FilterBar
          selected={selected}
          onSelect={setSelected}
          query={query}
          onQuery={setQuery}
          placeholder="Search faculty by name or designation…"
        />

        {filters.courses.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyBold") }}>
              Course
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <FilterChip label="All Courses" active={!courseId} onPress={() => { setCourseId(""); setSubjectId(""); }} />
              {filters.courses.map((c) => (
                <FilterChip
                  key={c.id}
                  label={c.title}
                  active={courseId === c.id}
                  onPress={() => {
                    setCourseId(c.id);
                    setSubjectId("");
                  }}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {filters.academicYears.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyBold") }}>
              Academic Year
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <FilterChip label="All Years" active={!academicYearId} onPress={() => setAcademicYearId("")} />
              {filters.academicYears.map((y) => (
                <FilterChip
                  key={y.id}
                  label={y.label}
                  active={academicYearId === y.id}
                  onPress={() => setAcademicYearId(y.id)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {availableSubjects.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyBold") }}>
              Subject
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <FilterChip label="All Subjects" active={!subjectId} onPress={() => setSubjectId("")} />
              {availableSubjects.map((s) => (
                <FilterChip
                  key={s.id}
                  label={`${s.code}: ${s.title}`}
                  active={subjectId === s.id}
                  onPress={() => setSubjectId(s.id)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}
      </SoftSurface>

      {loading ? (
        <LoadingSkeleton count={3} />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void loadFaculty()} />
      ) : faculty.length === 0 ? (
        <EmptyState
          icon="people-outline"
          tone="blue"
          title="Information will be updated soon."
          description={emptyDesc}
          actionLabel={courseId || academicYearId || subjectId || query ? "Clear Filters" : undefined}
          onAction={
            courseId || academicYearId || subjectId || query
              ? () => {
                  setSelected("all");
                  setCourseId("");
                  setAcademicYearId("");
                  setSubjectId("");
                  setQuery("");
                }
              : undefined
          }
        />
      ) : (
        <View
          style={{
            flexDirection: isTablet ? "row" : "column",
            flexWrap: isTablet ? "wrap" : "nowrap",
            gap: 14,
          }}
        >
          {faculty.map((member) => {
            const photo = publicApi.resolveMediaUrl(member.photoUrl);
            return (
              <AppCard key={member.id} tone="pure" style={{ width: isTablet ? "48.5%" : "100%", gap: 10 }}>
                {photo ? <SafeImage uri={photo} alt={member.fullName} height={170} /> : null}
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <CollegeBadge slug={member.collegeSlug} />
                  {member.gender ? (
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyMedium") }}>
                      {member.gender}
                    </Text>
                  ) : null}
                </View>
                <Text style={{ color: theme.colors.onSurface, fontSize: 16.5, ...font("displayBold") }}>
                  {member.fullName}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyMedium") }}>
                  {member.designation}
                  {member.department ? ` · ${member.department}` : ""}
                </Text>
                {member.qualification ? (
                  <Text style={{ color: theme.colors.onSurface, fontSize: 12.5, ...font("bodySemiBold") }}>
                    Qualification: {member.qualification}
                  </Text>
                ) : null}
                {member.teachingExperienceYears !== null ? (
                  <Text style={{ color: theme.colors.primary, fontSize: 12.5, ...font("bodySemiBold") }}>
                    Teaching Experience: {member.teachingExperienceYears} year(s)
                  </Text>
                ) : null}
                {member.experienceSummary ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, lineHeight: 18, ...font("bodyRegular") }}>
                    {member.experienceSummary}
                  </Text>
                ) : null}
                {member.subjects.length > 0 ? (
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                    Subjects: {member.subjects.map((s) => s.title).join(", ")}
                  </Text>
                ) : null}
              </AppCard>
            );
          })}
        </View>
      )}
    </>
  );
}

function FacilitiesView({ emptyDesc }: { emptyDesc: string }) {
  const { theme, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const facilities: PublicFacility[] = getPublicFacilities();

  return (
    <>
      <StatusBanner
        tone="info"
        icon="info-outline"
        text="Facilities API gap: a dedicated public facilities endpoint is not yet implemented in the backend. College-specific facility images are shown inside each College page."
      />
      {facilities.length === 0 ? (
        <EmptyState
          icon="domain"
          tone="teal"
          title="Facilities directory pending API"
          description={emptyDesc}
          actionLabel="Explore Colleges"
          onAction={() => router.push("/(public)/colleges")}
        />
      ) : (
        <View
          style={{
            flexDirection: isTablet ? "row" : "column",
            flexWrap: isTablet ? "wrap" : "nowrap",
            gap: 14,
          }}
        >
          {facilities.map((item) => (
            <AppCard key={item.id} tone="pure" style={{ width: isTablet ? "48.5%" : "100%", gap: 10 }}>
              {item.imageUrl ? <SafeImage uri={item.imageUrl} alt={item.title} height={160} /> : null}
              <CollegeBadge slug={item.collegeSlug} />
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                {item.title}
              </Text>
            </AppCard>
          ))}
        </View>
      )}
    </>
  );
}

function EventsView({ emptyDesc }: { emptyDesc: string }) {
  const { theme, font } = useAppTheme();
  const [selected, setSelected] = useState<CollegeSlug | "all">("all");
  const [kind, setKind] = useState<"all" | "event" | "achievement">("all");
  const [query, setQuery] = useState("");
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loading, setLoading] = useState(publicApi.isBackendConfigured);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!publicApi.isBackendConfigured) {
      setEvents([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await publicApi.fetchEvents({
        collegeSlug: selected === "all" ? undefined : selected,
        kind,
        search: query.trim() || undefined,
        limit: 50,
      });
      setEvents(data);
    } catch {
      setError("Unable to load published events and achievements right now.");
    } finally {
      setLoading(false);
    }
  }, [selected, kind, query]);

  useEffect(() => {
    void load();
  }, [load]);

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
          {(["all", "event", "achievement"] as const).map((option) => (
            <FilterChip
              key={option}
              label={option === "all" ? "All" : option === "event" ? "Events" : "Achievements"}
              active={kind === option}
              onPress={() => setKind(option)}
            />
          ))}
        </View>
      </SoftSurface>

      {loading ? (
        <LoadingSkeleton count={3} />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : events.length === 0 ? (
        <EmptyState
          icon="event"
          tone="gold"
          title="Information will be updated soon."
          description={emptyDesc}
        />
      ) : (
        events.map((ev) => {
          const img = publicApi.resolveMediaUrl(ev.imageUrl);
          const dateLabel = formatDate(ev.eventDateIso);
          return (
            <AppCard key={ev.id} tone="pure" style={{ gap: 10 }}>
              {img ? <SafeImage uri={img} alt={ev.title} height={170} /> : null}
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <CollegeBadge slug={ev.collegeSlug} />
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodySemiBold") }}>
                  {dateLabel ?? (ev.kind === "achievement" ? "Achievement" : "Event")}
                </Text>
              </View>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                {ev.title}
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14, lineHeight: 20, ...font("bodyRegular") }}>
                {ev.summary}
              </Text>
            </AppCard>
          );
        })
      )}
    </>
  );
}

function GalleryView({ emptyDesc }: { emptyDesc: string }) {
  const { theme, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const items: PublicGalleryItem[] = getPublicGallery();

  if (items.length === 0) {
    return (
      <EmptyState
        icon="photo-library"
        tone="coral"
        title="View galleries per College & Course"
        description={emptyDesc}
        actionLabel="Browse Colleges"
        onAction={() => router.push("/(public)/colleges")}
      />
    );
  }

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
      {items.map((item) => (
        <AppCard key={item.id} tone="pure" style={{ width: isTablet ? "48.5%" : "100%", gap: 10 }}>
          <SafeImage uri={item.imageUrl} alt={item.altText} height={190} />
          <CollegeBadge slug={item.collegeSlug} />
          <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
            {item.title}
          </Text>
        </AppCard>
      ))}
    </View>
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
        actionLabel="Browse Colleges"
        onAction={() => router.push("/(public)/colleges")}
      />
    );
  }

  return (
    <AppCard tone="pure" style={{ gap: 12 }}>
      {contact.addressLines.length > 0 ? (
        <Text selectable style={{ color: theme.colors.onSurface, fontSize: 15, ...font("bodyRegular") }}>
          {contact.addressLines.join("\n")}
        </Text>
      ) : null}
      {contact.phoneNumbers.map((phone) => (
        <Pressable key={phone} onPress={() => void Linking.openURL(`tel:${phone.replace(/\s+/g, "")}`)} accessibilityRole="button">
          <Text style={{ color: soft.brandBlue, fontSize: 15, ...font("bodyBold") }}>{phone}</Text>
        </Pressable>
      ))}
      {contact.emails.map((email) => (
        <Pressable key={email} onPress={() => void Linking.openURL(`mailto:${email}`)} accessibilityRole="button">
          <Text style={{ color: soft.brandBlue, fontSize: 15, ...font("bodyBold") }}>{email}</Text>
        </Pressable>
      ))}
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

  return (
    <>
      <EmptyState
        icon="info"
        tone="purple"
        title="Information will be updated soon."
        description={emptyDesc}
      />
      <View style={{ gap: 12 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}>
          Constituent Colleges
        </Text>
        {colleges.map((c) => {
          const meta = SLUG_TO_ICON[c.slug];
          const accent = theme.college[c.slug];
          return (
            <Pressable key={c.slug} onPress={() => router.push(`/college/${c.slug}`)} accessibilityRole="button">
              <AppCard tone="pure" accentColor={accent.primary} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 18 }}>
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
      <AppButton label="Admission Enquiry" icon="how-to-reg" onPress={() => router.push("/admissions")} />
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
        fixedHeader={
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
          description="This information section does not exist. Please return to the More menu."
          actionLabel="Go to More"
          onAction={() => router.replace("/(public)/more")}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      keyboardShouldPersistTaps="handled"
      fixedHeader={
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
