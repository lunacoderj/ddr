import {
  AdmissionEnquirySchema,
  COLLEGE_LABELS,
  COLLEGE_SLUGS,
  type CollegeSlug,
} from "@ddr/contracts";
import { MaterialIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { useAppTheme } from "@/hooks/use-app-theme";

export function AdmissionsScreen({ defaultCollege }: { defaultCollege?: string }) {
  const { theme } = useAppTheme();
  const initialCollege: CollegeSlug = COLLEGE_SLUGS.includes(defaultCollege as CollegeSlug)
    ? (defaultCollege as CollegeSlug)
    : "paramedical";

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [collegeSlug, setCollegeSlug] = useState<CollegeSlug>(initialCollege);
  const [programInterest, setProgramInterest] = useState("");
  const [message, setMessage] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [devResult, setDevResult] = useState<string | null>(null);

  function handleSubmit() {
    setDevResult(null);
    const parsed = AdmissionEnquirySchema.safeParse({
      fullName,
      phone,
      email,
      collegeSlug,
      programInterest,
      message,
      consentAccepted,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    // Development-only local validation feedback (NO fake DB/SMS/email claim).
    setDevResult(
      `Input validated for DDR ${COLLEGE_LABELS[parsed.data.collegeSlug]} College. No database record, email, or SMS was sent — live submission connects in Phase 4.`,
    );
    setFullName("");
    setPhone("");
    setEmail("");
    setProgramInterest("");
    setMessage("");
    setConsentAccepted(false);
  }

  const inputStyle = (hasError: boolean) => ({
    minHeight: 48,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: hasError ? theme.colors.error : theme.colors.outlineVariant,
    backgroundColor: theme.colors.surfaceContainerLowest,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: theme.colors.onSurface,
    fontSize: theme.typography.bodyLg.fontSize,
  });

  const labelStyle = {
    color: theme.colors.onSurfaceVariant,
    fontSize: theme.typography.labelMd.fontSize,
    fontWeight: "600" as const,
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{
        padding: theme.spacing.mobilePageMargin,
        gap: theme.spacing.gutterMd,
        paddingBottom: 40,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          gap: 10,
          backgroundColor: theme.semantic.info.container,
          borderRadius: theme.radii.md,
          padding: 12,
        }}
      >
        <MaterialIcons name="info-outline" size={18} color={theme.semantic.info.onContainer} />
        <Text
          style={{
            flex: 1,
            color: theme.semantic.info.onContainer,
            fontSize: theme.typography.bodySm.fontSize,
          }}
        >
          Development Mode: Validates locally only. No SMS, email, payment, or production
          database write occurs in Phase 3.
        </Text>
      </View>

      {devResult ? (
        <View
          accessibilityRole="alert"
          style={{
            flexDirection: "row",
            gap: 10,
            backgroundColor: theme.semantic.success.container,
            borderRadius: theme.radii.md,
            padding: 14,
          }}
        >
          <MaterialIcons
            name="check-circle"
            size={20}
            color={theme.semantic.success.onContainer}
          />
          <Text
            selectable
            style={{
              flex: 1,
              color: theme.semantic.success.onContainer,
              fontSize: theme.typography.bodySm.fontSize,
              fontWeight: "600",
            }}
          >
            {devResult}
          </Text>
        </View>
      ) : null}

      <AppCard style={{ gap: 16 }}>
        <View style={{ gap: 6 }}>
          <Text style={labelStyle}>Full name *</Text>
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder="Enter your full name"
            placeholderTextColor={theme.colors.onSurfaceVariant}
            style={inputStyle(Boolean(fieldErrors.fullName))}
          />
          {fieldErrors.fullName ? (
            <Text style={{ color: theme.colors.error, fontSize: 12 }}>{fieldErrors.fullName}</Text>
          ) : null}
        </View>

        <View style={{ gap: 6 }}>
          <Text style={labelStyle}>Phone number *</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="+91 98XXXXXXXX"
            placeholderTextColor={theme.colors.onSurfaceVariant}
            style={inputStyle(Boolean(fieldErrors.phone))}
          />
          {fieldErrors.phone ? (
            <Text style={{ color: theme.colors.error, fontSize: 12 }}>{fieldErrors.phone}</Text>
          ) : null}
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
            style={inputStyle(Boolean(fieldErrors.email))}
          />
          {fieldErrors.email ? (
            <Text style={{ color: theme.colors.error, fontSize: 12 }}>{fieldErrors.email}</Text>
          ) : null}
        </View>

        <View style={{ gap: 8 }}>
          <Text style={labelStyle}>College of interest *</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {COLLEGE_SLUGS.map((slug) => {
              const active = collegeSlug === slug;
              return (
                <Pressable
                  key={slug}
                  onPress={() => setCollegeSlug(slug)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={{
                    minHeight: 40,
                    paddingHorizontal: 14,
                    borderRadius: theme.radii.full,
                    backgroundColor: active
                      ? theme.colors.primary
                      : theme.colors.surfaceContainerLow,
                    borderWidth: active ? 0 : 1,
                    borderColor: theme.colors.outlineVariant,
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: active ? theme.colors.onPrimary : theme.colors.onSurface,
                      fontSize: 13,
                      fontWeight: "600",
                    }}
                  >
                    {COLLEGE_LABELS[slug]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={labelStyle}>Program interest (optional)</Text>
          <TextInput
            value={programInterest}
            onChangeText={setProgramInterest}
            placeholder="Official course catalog pending"
            placeholderTextColor={theme.colors.onSurfaceVariant}
            style={inputStyle(false)}
          />
        </View>

        <View style={{ gap: 6 }}>
          <Text style={labelStyle}>Message (optional)</Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            placeholder="Ask a question about admissions…"
            placeholderTextColor={theme.colors.onSurfaceVariant}
            style={[inputStyle(false), { minHeight: 96 }]}
          />
        </View>

        <Pressable
          onPress={() => setConsentAccepted((prev) => !prev)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consentAccepted }}
          style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, minHeight: 44 }}
        >
          <MaterialIcons
            name={consentAccepted ? "check-box" : "check-box-outline-blank"}
            size={24}
            color={consentAccepted ? theme.colors.primary : theme.colors.onSurfaceVariant}
          />
          <Text
            style={{
              flex: 1,
              color: theme.colors.onSurfaceVariant,
              fontSize: theme.typography.bodySm.fontSize,
              lineHeight: 18,
            }}
          >
            I agree to be contacted by DDR Group of Institutions regarding this enquiry once
            official admissions support is live.
          </Text>
        </Pressable>
        {fieldErrors.consentAccepted ? (
          <Text style={{ color: theme.colors.error, fontSize: 12 }}>
            {fieldErrors.consentAccepted}
          </Text>
        ) : null}

        <AppButton label="Submit Enquiry" icon="send" onPress={handleSubmit} />
      </AppCard>
    </ScrollView>
  );
}
