import type {
  CollegeSlug,
  PublicDynamicCollegeSummary,
  PublicEvent,
  PublicNotice,
} from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { SafeImage } from "@/components/safe-image";
import { ScreenContainer } from "@/components/screen-container";
import {
  CurvedHero,
  DdrLogoMark,
  SoftIconWell,
  SoftSurface,
  SoftThemeToggle,
  type SoftTone,
} from "@/components/soft-surface";
import { ErrorState, LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useResponsive } from "@/hooks/use-responsive";
import { publicApi } from "@/lib/public-api";
import { INSTITUTIONAL_PROFILE, getPublicColleges } from "@/lib/public-data";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

const COLLEGE_META: Record<CollegeSlug, { icon: IconName; tone: SoftTone }> = {
  paramedical: { icon: "biotech", tone: "purple" },
  nursing: { icon: "local-hospital", tone: "teal" },
  physiotherapy: { icon: "accessibility-new", tone: "blue" },
};

function isKnownSlug(s: string): s is CollegeSlug {
  return s === "paramedical" || s === "nursing" || s === "physiotherapy";
}

function formatShortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

const QUICK_LINKS: Array<{
  title: string;
  subtitle: string;
  icon: IconName;
  tone: SoftTone;
  href:
    | "/(public)/courses"
    | "/info/faculty"
    | "/info/facilities"
    | "/(public)/notices"
    | "/info/gallery"
    | "/info/about";
}> = [
  { title: "Courses", subtitle: "Programs", icon: "menu-book", tone: "violet", href: "/(public)/courses" },
  { title: "Faculty", subtitle: "Directory", icon: "people", tone: "blue", href: "/info/faculty" },
  { title: "Facilities", subtitle: "Campus", icon: "domain", tone: "teal", href: "/info/facilities" },
  { title: "Notices", subtitle: "Circulars", icon: "notifications", tone: "gold", href: "/(public)/notices" },
  { title: "Gallery", subtitle: "Media", icon: "photo-library", tone: "coral", href: "/info/gallery" },
  { title: "About Us", subtitle: "Institution", icon: "info", tone: "purple", href: "/info/about" },
];

export function HomeScreen() {
  const { theme, soft, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const [dynColleges, setDynColleges] = useState<PublicDynamicCollegeSummary[] | null>(null);
  const [notices, setNotices] = useState<PublicNotice[]>([]);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loading, setLoading] = useState(publicApi.isBackendConfigured);
  const [refreshing, setRefreshing] = useState(false);
  const [collegesError, setCollegesError] = useState<string | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!publicApi.isBackendConfigured) {
      setDynColleges(null);
      setNotices([]);
      setEvents([]);
      setCollegesError(null);
      setFeedError(null);
      setLoading(false);
      return;
    }

    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setCollegesError(null);
    setFeedError(null);

    const [colRes, notRes, evtRes] = await Promise.allSettled([
      publicApi.fetchDynamicColleges(),
      publicApi.fetchNotices({ limit: 4 }),
      publicApi.fetchEvents({ limit: 4 }),
    ]);

    if (colRes.status === "fulfilled") {
      setDynColleges(colRes.value);
    } else {
      setDynColleges(null);
      setCollegesError("Live college details could not be loaded right now.");
    }

    if (notRes.status === "fulfilled") {
      setNotices(notRes.value);
    }
    if (evtRes.status === "fulfilled") {
      setEvents(evtRes.value);
    }
    if (notRes.status === "rejected" || evtRes.status === "rejected") {
      setFeedError("Some live notices or events could not be loaded right now.");
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const fallbackColleges = getPublicColleges();
  const { contact } = INSTITUTIONAL_PROFILE;
  const hasVerifiedContact =
    contact.addressLines.length > 0 ||
    contact.phoneNumbers.length > 0 ||
    contact.emails.length > 0;

  return (
    <ScreenContainer
      hasFloatingTabBar
      gap={22}
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      hero={
        <CurvedHero
          title="Welcome to DDR Campus"
          subtitle="Explore Paramedical, Nursing, and Physiotherapy openly. Verified institutional updates are published as supplied."
          eyebrow={
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <DdrLogoMark size={38} />
              <CollegeBadge slug="group" onHero />
            </View>
          }
          trailing={<SoftThemeToggle onHero />}
        >
          <View style={{ flexDirection: "row", gap: 10, marginTop: 6 }}>
            <View style={{ flex: 1 }}>
              <AppButton
                label={isTablet ? "Admission Enquiry" : "Enquiry"}
                icon="how-to-reg"
                variant="heroLight"
                accessibilityHint="Open the admission enquiry form"
                onPress={() => router.push("/admissions")}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppButton
                label={isTablet ? "Explore Courses" : "Courses"}
                icon="menu-book"
                variant="accent"
                accessibilityHint="Browse courses across all three colleges"
                onPress={() => router.push("/(public)/courses")}
              />
            </View>
          </View>
        </CurvedHero>
      }
    >
      {/* Quick-Access Grid */}
      <FadeInView>
        <SoftSurface variant="pure" radius={26} style={{ padding: 14, gap: 12 }}>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "space-between",
              rowGap: 14,
              columnGap: 8,
            }}
          >
            {QUICK_LINKS.map((item) => (
              <Pressable
                key={item.href}
                onPress={() => router.push(item.href)}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}: ${item.subtitle}`}
                style={({ pressed }) => ({
                  width: isTablet ? "15%" : "30.5%",
                  alignItems: "center",
                  gap: 6,
                  paddingVertical: 4,
                  minHeight: 74,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                })}
              >
                <SoftIconWell icon={item.icon} tone={item.tone} size={48} radius={16} />
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.colors.onSurface,
                    fontSize: 12,
                    textAlign: "center",
                    ...font("bodyBold"),
                  }}
                >
                  {item.title}
                </Text>
              </Pressable>
            ))}
          </View>
        </SoftSurface>
      </FadeInView>

      {collegesError ? (
        <StatusBanner
          tone="warning"
          icon="cloud-off"
          text={`${collegesError} Showing baseline college links below.`}
        />
      ) : null}

      {/* Constituent Colleges (Dynamic when API responds) */}
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 19, ...font("displayBold") }}>
            Our Three Colleges
          </Text>
          <Pressable
            onPress={() => router.push("/(public)/colleges")}
            accessibilityRole="button"
            accessibilityLabel="See all colleges"
            style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: "center" }}
          >
            <Text style={{ color: soft.brandViolet, fontSize: 13, ...font("bodyBold") }}>
              See all →
            </Text>
          </Pressable>
        </View>

        {loading ? (
          <LoadingSkeleton count={2} />
        ) : dynColleges !== null ? (
          dynColleges.length === 0 ? (
            <EmptyState
              icon="domain"
              tone="violet"
              title="No colleges published yet"
              description="Published colleges will appear here automatically once approved by the institution."
            />
          ) : (
            <View
              style={{
                flexDirection: isTablet ? "row" : "column",
                alignItems: isTablet ? "stretch" : undefined,
                gap: 14,
              }}
            >
              {dynColleges.map((college) => {
                const slugKey = isKnownSlug(college.slug) ? college.slug : null;
                const accent = slugKey ? theme.college[slugKey].primary : theme.colors.primary;
                const meta = slugKey
                  ? COLLEGE_META[slugKey]
                  : { icon: "domain" as IconName, tone: "violet" as SoftTone };
                const cover = publicApi.resolveMediaUrl(college.coverImageUrl);
                return (
                  <Pressable
                    key={college.id}
                    onPress={() => router.push(`/college/${college.slug}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${college.name}`}
                    style={({ pressed }) => ({
                      flex: isTablet ? 1 : undefined,
                      width: isTablet ? undefined : "100%",
                      transform: [{ scale: pressed ? 0.98 : 1 }],
                    })}
                  >
                    <AppCard
                      tone="pure"
                      accentColor={accent}
                      style={{ flex: isTablet ? 1 : undefined, paddingTop: 18, gap: 12 }}
                    >
                      {cover ? (
                        <SafeImage uri={cover} alt={college.name} height={140} />
                      ) : null}
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                        }}
                      >
                        <SoftIconWell icon={meta.icon} tone={meta.tone} size={46} radius={15} filled />
                        {slugKey ? <CollegeBadge slug={slugKey} /> : null}
                      </View>
                      <View style={{ gap: 4, flex: 1 }}>
                        <Text
                          style={{
                            color: theme.colors.onSurface,
                            fontSize: 16.5,
                            lineHeight: 22,
                            ...font("displayBold"),
                          }}
                        >
                          {college.name}
                        </Text>
                        {college.associatedHospitalName ? (
                          <Text style={{ color: accent, fontSize: 12, ...font("bodySemiBold") }}>
                            Associated Hospital: {college.associatedHospitalName}
                          </Text>
                        ) : null}
                        <Text
                          style={{
                            color: theme.colors.onSurfaceVariant,
                            fontSize: 12.5,
                            lineHeight: 18,
                            ...font("bodyRegular"),
                          }}
                        >
                          {college.shortDescription ??
                            college.overview ??
                            "Information will be updated soon."}
                        </Text>
                      </View>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          paddingTop: 4,
                        }}
                      >
                        <Text style={{ color: accent, fontSize: 12.5, ...font("bodyBold") }}>
                          {college.coursesCount > 0
                            ? `${college.coursesCount} course(s) · Explore`
                            : "Explore college"}
                        </Text>
                        <MaterialIcons name="arrow-forward" size={18} color={accent} />
                      </View>
                    </AppCard>
                  </Pressable>
                );
              })}
            </View>
          )
        ) : (
          <View
            style={{
              flexDirection: isTablet ? "row" : "column",
              alignItems: isTablet ? "stretch" : undefined,
              gap: 14,
            }}
          >
            {fallbackColleges.map((college) => {
              const accent = theme.college[college.slug];
              const meta = COLLEGE_META[college.slug];
              return (
                <Pressable
                  key={college.slug}
                  onPress={() => router.push(`/college/${college.slug}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${college.name}`}
                  style={({ pressed }) => ({
                    flex: isTablet ? 1 : undefined,
                    width: isTablet ? undefined : "100%",
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                  })}
                >
                  <AppCard
                    tone="pure"
                    accentColor={accent.primary}
                    style={{ flex: isTablet ? 1 : undefined, paddingTop: 20, gap: 12 }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                      }}
                    >
                      <SoftIconWell icon={meta.icon} tone={meta.tone} size={46} radius={15} filled />
                      <CollegeBadge slug={college.slug} />
                    </View>
                    <View style={{ gap: 4, flex: 1 }}>
                      <Text
                        style={{
                          color: theme.colors.onSurface,
                          fontSize: 16.5,
                          lineHeight: 22,
                          ...font("displayBold"),
                        }}
                      >
                        {college.name}
                      </Text>
                      <Text
                        style={{
                          color: theme.colors.onSurfaceVariant,
                          fontSize: 12.5,
                          lineHeight: 18,
                          ...font("bodyRegular"),
                        }}
                      >
                        {college.overview ?? "Information will be updated soon."}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingTop: 4,
                      }}
                    >
                      <Text style={{ color: accent.primary, fontSize: 12.5, ...font("bodyBold") }}>
                        Explore college
                      </Text>
                      <MaterialIcons name="arrow-forward" size={18} color={accent.primary} />
                    </View>
                  </AppCard>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {feedError ? (
        <ErrorState
          title="Updates unavailable"
          description={feedError}
          onRetry={() => void load(false)}
        />
      ) : null}

      {/* Latest Notices */}
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 19, ...font("displayBold") }}>
            Latest Notices
          </Text>
          <Pressable
            onPress={() => router.push("/(public)/notices")}
            accessibilityRole="button"
            style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: "center" }}
          >
            <Text style={{ color: soft.brandViolet, fontSize: 13, ...font("bodyBold") }}>
              View all →
            </Text>
          </Pressable>
        </View>
        {loading ? (
          <LoadingSkeleton count={1} />
        ) : notices.length === 0 ? (
          <EmptyState
            icon="notifications-none"
            tone="gold"
            title="Information will be updated soon."
            description="Official circulars and admission announcements will appear here once published."
          />
        ) : (
          notices.map((n) => (
            <Pressable key={n.id} onPress={() => router.push("/(public)/notices")} accessibilityRole="button">
              <AppCard tone="pure" style={{ gap: 6 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <CollegeBadge slug={n.collegeSlug} />
                  <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodySemiBold") }}>
                    {formatShortDate(n.publishedAtIso) ?? n.category}
                  </Text>
                </View>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                  {n.title}
                </Text>
                <Text numberOfLines={2} style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, lineHeight: 18, ...font("bodyRegular") }}>
                  {n.summary}
                </Text>
              </AppCard>
            </Pressable>
          ))
        )}
      </View>

      {/* Events & Achievements */}
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 19, ...font("displayBold") }}>
            Events & Achievements
          </Text>
          <Pressable
            onPress={() => router.push("/info/events")}
            accessibilityRole="button"
            style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: "center" }}
          >
            <Text style={{ color: soft.brandViolet, fontSize: 13, ...font("bodyBold") }}>
              View all →
            </Text>
          </Pressable>
        </View>
        {loading ? (
          <LoadingSkeleton count={1} />
        ) : events.length === 0 ? (
          <EmptyState
            icon="event"
            tone="blue"
            title="Information will be updated soon."
            description="Verified campus events and milestones will be listed here—no fabricated statistics are shown."
          />
        ) : (
          events.map((ev) => {
            const img = publicApi.resolveMediaUrl(ev.imageUrl);
            return (
              <Pressable key={ev.id} onPress={() => router.push("/info/events")} accessibilityRole="button">
                <AppCard tone="pure" style={{ gap: 8 }}>
                  {img ? <SafeImage uri={img} alt={ev.title} height={140} /> : null}
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <CollegeBadge slug={ev.collegeSlug} />
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodySemiBold") }}>
                      {formatShortDate(ev.eventDateIso) ?? (ev.kind === "achievement" ? "Achievement" : "Event")}
                    </Text>
                  </View>
                  <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                    {ev.title}
                  </Text>
                  <Text numberOfLines={2} style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, lineHeight: 18, ...font("bodyRegular") }}>
                    {ev.summary}
                  </Text>
                </AppCard>
              </Pressable>
            );
          })
        )}
      </View>

      {/* Admission Enquiry CTA */}
      <AppCard tone="pure" accentColor={soft.brandBlue} style={{ padding: 20, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <SoftIconWell icon="how-to-reg" tone="blue" size={46} radius={16} filled />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 17, ...font("displayBold") }}>
              Have Admission Questions?
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
              Submit an enquiry for Paramedical, Nursing, or Physiotherapy.
            </Text>
          </View>
        </View>
        <AppButton
          label="Open Admission Enquiry"
          icon="send"
          variant="accent"
          onPress={() => router.push("/admissions")}
        />
      </AppCard>

      {hasVerifiedContact ? (
        <AppCard tone="pure" style={{ gap: 8 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
            Contact & Location
          </Text>
          {contact.addressLines.length > 0 ? (
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
              {contact.addressLines.join(", ")}
            </Text>
          ) : null}
        </AppCard>
      ) : (
        <Pressable
          onPress={() => router.push("/info/contact")}
          accessibilityRole="button"
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
        >
          <AppCard style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <SoftIconWell icon="location-on" tone="coral" size={42} radius={14} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("displayBold") }}>
                Contact & Location
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
                Information will be updated soon.
              </Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={theme.colors.onSurfaceVariant} />
          </AppCard>
        </Pressable>
      )}
    </ScreenContainer>
  );
}
