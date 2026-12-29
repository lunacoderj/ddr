import {
  COLLEGE_LABELS,
  COLLEGE_SLUGS,
  type CollegeSlug,
  type PublicDynamicCourseSummary,
} from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useResponsive } from "@/hooks/use-responsive";
import { publicApi } from "@/lib/public-api";

export function AdmissionsScreen({
  defaultCollege,
  defaultCourse,
}: {
  defaultCollege?: string;
  defaultCourse?: string;
}) {
  const { theme, soft, font } = useAppTheme();
  const { isTablet } = useResponsive();
  const initialCollege: CollegeSlug = COLLEGE_SLUGS.includes(defaultCollege as CollegeSlug)
    ? (defaultCollege as CollegeSlug)
    : "paramedical";

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug>(initialCollege);
  const [programInterest, setProgramInterest] = useState(defaultCourse ?? "");
  const [qualification, setQualification] = useState("");
  const [message, setMessage] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    referenceId: string;
    message: string;
    persisted: boolean;
  } | null>(null);

  const [verifiedCourses, setVerifiedCourses] = useState<PublicDynamicCourseSummary[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!publicApi.isBackendConfigured) {
      setVerifiedCourses([]);
      return;
    }
    setCoursesLoading(true);
    publicApi
      .fetchDynamicCourses(collegeSlug)
      .then((list) => {
        if (active) setVerifiedCourses(list ?? []);
      })
      .catch(() => {
        if (active) setVerifiedCourses([]);
      })
      .finally(() => {
        if (active) setCoursesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [collegeSlug]);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(public)/home");
  };

  async function handleSubmit() {
    setSubmitError(null);
    setResult(null);
    setSubmitting(true);
    try {
      const response = await publicApi.submitAdmissionEnquiry({
        fullName,
        phone,
        email,
        collegeSlug,
        programInterest,
        qualification,
        message,
        consentAccepted,
      });

      if (!response.ok) {
        setFieldErrors(response.fieldErrors ?? {});
        setSubmitError(response.error);
        return;
      }

      setFieldErrors({});
      setResult({
        referenceId: response.referenceId,
        message: response.message,
        persisted: response.persisted,
      });
      setFullName("");
      setPhone("");
      setEmail("");
      setProgramInterest("");
      setQualification("");
      setMessage("");
      setConsentAccepted(false);
    } catch {
      setSubmitError("Unable to process your enquiry right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputStyle = (hasError: boolean) => ({
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderTopColor: hasError ? theme.colors.error : soft.borderSubtle,
    borderLeftColor: hasError ? theme.colors.error : soft.borderSubtle,
    borderRightColor: hasError ? theme.colors.error : soft.borderHighlight,
    borderBottomColor: hasError ? theme.colors.error : soft.borderHighlight,
    backgroundColor: soft.surfaceInset,
    boxShadow: soft.shadowInset,
    paddingHorizontal: 15,
    paddingVertical: 11,
    color: theme.colors.onSurface,
    fontSize: 15,
    ...font("bodyRegular"),
  });

  const labelStyle = {
    color: theme.colors.onSurface,
    fontSize: 12.5,
    ...font("bodyBold"),
  };

  return (
    <ScreenContainer
      keyboardShouldPersistTaps="handled"
      paddingBottom={44}
      hero={
        <CurvedHero
          title="Admission Enquiry"
          subtitle="Share your interest in Paramedical, Nursing, or Physiotherapy programs."
          showBack
          onBack={handleBack}
          eyebrow={<CollegeBadge slug={collegeSlug} onHero />}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        <StatusBanner
          tone="info"
          text={
            publicApi.isBackendConfigured
              ? "Enquiries are submitted to the configured campus service."
              : "Development-Only Mode: Submissions are validated locally and are NOT permanently saved. No SMS, email, or database record is created until the backend is connected."
          }
        />

        {result ? (
          <StatusBanner
            tone="success"
            text={`Reference: ${result.referenceId} — ${result.message}${
              !result.persisted ? " (Not persisted)" : ""
            }`}
          />
        ) : null}

        {submitError ? <StatusBanner tone="error" text={submitError} /> : null}

        <AppCard tone="pure" style={{ gap: 16, padding: 20 }}>
          <View style={{ flexDirection: isTablet ? "row" : "column", gap: 16 }}>
            <View style={{ gap: 6, flex: isTablet ? 1 : undefined }}>
              <Text style={labelStyle}>Applicant name *</Text>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Enter your full name"
                placeholderTextColor={theme.colors.onSurfaceVariant}
                accessibilityLabel="Applicant name"
                autoCapitalize="words"
                style={inputStyle(Boolean(fieldErrors.fullName))}
              />
              {fieldErrors.fullName ? (
                <Text style={{ color: theme.colors.error, fontSize: 12, ...font("bodySemiBold") }}>
                  {fieldErrors.fullName}
                </Text>
              ) : null}
            </View>

            <View style={{ gap: 6, flex: isTablet ? 1 : undefined }}>
              <Text style={labelStyle}>Mobile number *</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="+91 98XXXXXXXX"
                placeholderTextColor={theme.colors.onSurfaceVariant}
                accessibilityLabel="Mobile number"
                style={inputStyle(Boolean(fieldErrors.phone))}
              />
              {fieldErrors.phone ? (
                <Text style={{ color: theme.colors.error, fontSize: 12, ...font("bodySemiBold") }}>
                  {fieldErrors.phone}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={labelStyle}>Preferred college *</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {COLLEGE_SLUGS.map((slug) => {
                const active = collegeSlug === slug;
                const accent = theme.college[slug];
                return (
                  <Pressable
                    key={slug}
                    onPress={() => setCollegeSlug(slug)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => ({
                      minHeight: 44,
                      paddingHorizontal: 16,
                      borderRadius: theme.radii.full,
                      backgroundColor: active ? accent.primary : soft.surfaceRaised,
                      borderWidth: 1,
                      borderTopColor: active ? "rgba(255,255,255,0.28)" : soft.borderHighlight,
                      borderLeftColor: active ? "rgba(255,255,255,0.22)" : soft.borderHighlight,
                      borderRightColor: active ? "rgba(0,0,0,0.12)" : soft.borderSubtle,
                      borderBottomColor: active ? "rgba(0,0,0,0.18)" : soft.borderSubtle,
                      boxShadow: active ? soft.shadowPrimary : soft.shadowRaisedSm,
                      justifyContent: "center",
                      transform: [{ scale: pressed ? 0.95 : 1 }],
                    })}
                  >
                    <Text
                      style={{
                        color: active ? "#FFFFFF" : theme.colors.onSurface,
                        fontSize: 13,
                        ...font("bodyBold"),
                      }}
                    >
                      {COLLEGE_LABELS[slug]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ flexDirection: isTablet ? "row" : "column", gap: 16 }}>
            <View style={{ gap: 6, flex: isTablet ? 1 : undefined }}>
              <Text style={labelStyle}>Course / Program interest</Text>
              <TextInput
                value={programInterest}
                onChangeText={setProgramInterest}
                placeholder={
                  verifiedCourses.length > 0
                    ? "Select below or enter course name"
                    : "Course list will be updated soon"
                }
                placeholderTextColor={theme.colors.onSurfaceVariant}
                accessibilityLabel="Course or program interest"
                style={inputStyle(Boolean(fieldErrors.programInterest))}
              />
              {coursesLoading ? (
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                  Loading published courses…
                </Text>
              ) : verifiedCourses.length > 0 ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                  {verifiedCourses.map((c) => (
                    <Pressable
                      key={c.id}
                      onPress={() => setProgramInterest(c.title)}
                      accessibilityRole="button"
                      style={{
                        minHeight: 44,
                        paddingHorizontal: 12,
                        borderRadius: theme.radii.full,
                        backgroundColor: soft.surfaceRaised,
                        borderWidth: 1,
                        borderColor: soft.borderSubtle,
                        justifyContent: "center",
                      }}
                    >
                      <Text style={{ color: theme.colors.onSurface, fontSize: 12, ...font("bodyMedium") }}>
                        {c.title}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>

            <View style={{ gap: 6, flex: isTablet ? 1 : undefined }}>
              <Text style={labelStyle}>Qualification</Text>
              <TextInput
                value={qualification}
                onChangeText={setQualification}
                placeholder="e.g., 10+2 Science / Graduate"
                placeholderTextColor={theme.colors.onSurfaceVariant}
                accessibilityLabel="Qualification"
                style={inputStyle(Boolean(fieldErrors.qualification))}
              />
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Email address (optional)</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="name@example.com"
              placeholderTextColor={theme.colors.onSurfaceVariant}
              accessibilityLabel="Email address"
              style={inputStyle(Boolean(fieldErrors.email))}
            />
            {fieldErrors.email ? (
              <Text style={{ color: theme.colors.error, fontSize: 12, ...font("bodySemiBold") }}>
                {fieldErrors.email}
              </Text>
            ) : null}
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Message / questions (optional)</Text>
            <TextInput
              value={message}
              onChangeText={setMessage}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              placeholder="Ask a question about admissions…"
              placeholderTextColor={theme.colors.onSurfaceVariant}
              accessibilityLabel="Message or questions"
              style={[inputStyle(false), { minHeight: 100 }]}
            />
          </View>

          <Pressable
            onPress={() => setConsentAccepted((prev) => !prev)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consentAccepted }}
            style={{
              flexDirection: "row",
              alignItems: "flex-start",
              gap: 11,
              minHeight: 48,
              padding: 12,
              borderRadius: 16,
              backgroundColor: consentAccepted ? theme.accent.container : soft.surfaceTint,
              borderWidth: 1,
              borderColor: consentAccepted ? soft.brandViolet : soft.borderSubtle,
            }}
          >
            <MaterialIcons
              name={consentAccepted ? "check-box" : "check-box-outline-blank"}
              size={24}
              color={consentAccepted ? soft.brandViolet : theme.colors.onSurfaceVariant}
            />
            <Text
              style={{
                flex: 1,
                color: consentAccepted ? theme.accent.onContainer : theme.colors.onSurfaceVariant,
                fontSize: 12.5,
                lineHeight: 19,
                ...font("bodyMedium"),
              }}
            >
              I agree to be contacted by DDR Group of Institutions regarding this admission
              enquiry once official admissions support is live.
            </Text>
          </Pressable>
          {fieldErrors.consentAccepted ? (
            <Text style={{ color: theme.colors.error, fontSize: 12, ...font("bodySemiBold") }}>
              {fieldErrors.consentAccepted}
            </Text>
          ) : null}

          <AppButton
            label={submitting ? "Validating Enquiry…" : "Submit Enquiry"}
            icon="send"
            loading={submitting}
            onPress={() => void handleSubmit()}
          />
        </AppCard>
      </FadeInView>
    </ScreenContainer>
  );
}
