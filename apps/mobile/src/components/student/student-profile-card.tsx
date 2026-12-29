import { COLLEGE_LABELS, type AuthSessionUser } from "@ddr/contracts";
import { Text, View } from "react-native";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { SoftIconWell } from "@/components/soft-surface";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";

/**
 * Renders verified student identity fields strictly from the authenticated session
 * (plus optional course title returned by the attendance API). Never invents missing fields.
 */
export function StudentProfileCard({
  user,
  courseTitle,
}: {
  user: AuthSessionUser;
  courseTitle?: string | null;
}) {
  const { theme, font } = useAppTheme();
  const student = user.student;
  const collegeSlug = student?.collegeSlug ?? user.collegeSlugs[0] ?? null;

  return (
    <AppCard tone="pure" style={{ padding: 18, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
        <SoftIconWell icon="school" tone="violet" size={52} radius={18} filled />
        <View style={{ flex: 1, gap: 3 }}>
          <Text
            numberOfLines={2}
            style={{ color: theme.colors.onSurface, fontSize: 18, ...font("displayBold") }}
          >
            {user.fullName}
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyMedium") }}>
            {student?.admissionNumber
              ? `Admission No.: ${student.admissionNumber}`
              : "Admission number pending"}
          </Text>
        </View>
        <StatusPill
          label={user.accountStatus === "active" ? "Active" : user.accountStatus}
          tone={user.accountStatus === "active" ? "success" : "warning"}
          compact
        />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        {collegeSlug ? <CollegeBadge slug={collegeSlug} /> : null}
        {student?.activeEnrollment?.rollNumber ? (
          <StatusPill
            label={`Roll: ${student.activeEnrollment.rollNumber}`}
            tone="info"
            compact
          />
        ) : null}
        {student?.activeEnrollment?.status ? (
          <StatusPill
            label={`Enrollment: ${student.activeEnrollment.status}`}
            tone="neutral"
            compact
          />
        ) : null}
      </View>

      {courseTitle ? (
        <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodySemiBold") }}>
          Course: {courseTitle}
        </Text>
      ) : null}
      {collegeSlug ? (
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
          DDR {COLLEGE_LABELS[collegeSlug]} College
        </Text>
      ) : null}
    </AppCard>
  );
}
