import { MaterialIcons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { AppCard } from "@/components/app-card";
import { useAppTheme } from "@/hooks/use-app-theme";
import {
  buildMonthGrid,
  classifyDailySession,
  formatMonthLabel,
  type DayAttendanceSlots,
  type DisplayAttendanceKind,
} from "@/lib/student-portal";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/**
 * Interactive monthly Sun–Sat attendance calendar showing Morning (M) and Afternoon (A)
 * indicators separately.
 *
 * CRITICAL: Empty days, Sundays, and `attendance_not_given` sessions are NEVER marked Absent.
 */
export function AttendanceCalendar({
  year,
  month,
  byDate,
  selectedDate,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  loading = false,
}: {
  year: number;
  month: number;
  byDate: Map<string, DayAttendanceSlots>;
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  loading?: boolean;
}) {
  const { theme, soft, font } = useAppTheme();
  const weeks = buildMonthGrid(year, month, byDate);

  const dotColor = (kind: DisplayAttendanceKind): string | null => {
    switch (kind) {
      case "present":
        return theme.semantic.success.primary;
      case "absent":
        return theme.colors.error;
      case "late":
        return theme.semantic.goldCrest.primary;
      case "excused":
        return theme.college.physiotherapy.primary;
      case "not_given":
      case "pending":
        return theme.semantic.warning.onContainer;
      default:
        return null;
    }
  };

  return (
    <AppCard tone="pure" style={{ padding: 14, gap: 12 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={onPrevMonth}
          disabled={loading}
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: soft.surfaceInset,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialIcons name="chevron-left" size={22} color={theme.colors.onSurface} />
        </Pressable>

        <Text
          accessibilityRole="header"
          style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}
        >
          {formatMonthLabel(year, month)}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={onNextMonth}
          disabled={loading}
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: soft.surfaceInset,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialIcons name="chevron-right" size={22} color={theme.colors.onSurface} />
        </Pressable>
      </View>

      {/* Weekday headers */}
      <View style={{ flexDirection: "row" }}>
        {WEEKDAYS.map((day, idx) => (
          <View key={day} style={{ flex: 1, alignItems: "center", paddingVertical: 4 }}>
            <Text
              style={{
                fontSize: 11,
                color: idx === 0 ? theme.colors.error : theme.colors.onSurfaceVariant,
                ...font("bodyBold"),
              }}
            >
              {day}
            </Text>
          </View>
        ))}
      </View>

      {/* Week rows */}
      <View style={{ gap: 6, opacity: loading ? 0.55 : 1 }}>
        {weeks.map((week, wIdx) => (
          <View key={wIdx} style={{ flexDirection: "row", gap: 3 }}>
            {week.map((cell) => {
              const isSelected = cell.inCurrentMonth && selectedDate === cell.date;
              const morningKind = classifyDailySession(cell.slots?.morning).kind;
              const afternoonKind = classifyDailySession(cell.slots?.afternoon).kind;
              const morningColor = dotColor(morningKind);
              const afternoonColor = dotColor(afternoonKind);

              const a11yStatus = cell.inCurrentMonth
                ? `${cell.date}: Morning ${classifyDailySession(cell.slots?.morning).label}, Afternoon ${classifyDailySession(cell.slots?.afternoon).label}`
                : "";

              return (
                <Pressable
                  key={cell.date}
                  disabled={!cell.inCurrentMonth}
                  accessibilityRole="button"
                  accessibilityLabel={a11yStatus}
                  accessibilityState={{ selected: isSelected, disabled: !cell.inCurrentMonth }}
                  onPress={() => onSelectDate(cell.date)}
                  style={{
                    flex: 1,
                    minHeight: 46,
                    borderRadius: 12,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                    paddingVertical: 4,
                    backgroundColor: isSelected
                      ? theme.accent.container
                      : cell.inCurrentMonth && cell.isWeekend
                        ? soft.surfaceTint
                        : cell.inCurrentMonth
                          ? soft.surfaceInset
                          : "transparent",
                    borderWidth: isSelected ? 1.5 : 0,
                    borderColor: isSelected ? theme.colors.primary : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      color: !cell.inCurrentMonth
                        ? theme.colors.outline
                        : isSelected
                          ? theme.accent.onContainer
                          : cell.isWeekend
                            ? theme.colors.onSurfaceVariant
                            : theme.colors.onSurface,
                      ...font(isSelected ? "bodyBold" : "bodyMedium"),
                    }}
                  >
                    {cell.dayOfMonth}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 4, minHeight: 8, alignItems: "center" }}>
                    <View
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 4,
                        backgroundColor: morningColor ?? "transparent",
                        borderWidth: cell.inCurrentMonth && !morningColor ? 0.5 : 0,
                        borderColor: theme.colors.outlineVariant,
                      }}
                    />
                    <View
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 4,
                        backgroundColor: afternoonColor ?? "transparent",
                        borderWidth: cell.inCurrentMonth && !afternoonColor ? 0.5 : 0,
                        borderColor: theme.colors.outlineVariant,
                      }}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {/* Legend */}
      <View
        style={{
          paddingTop: 8,
          borderTopWidth: 1,
          borderTopColor: soft.borderSubtle,
          gap: 6,
        }}
      >
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodySemiBold") }}>
          Each day shows 2 dots: left = Morning · right = Afternoon
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {[
            { label: "Present", color: theme.semantic.success.primary },
            { label: "Absent", color: theme.colors.error },
            { label: "Late", color: theme.semantic.goldCrest.primary },
            { label: "Excused", color: theme.college.physiotherapy.primary },
            { label: "Not Given (≠ Absent)", color: theme.semantic.warning.onContainer },
          ].map((item) => (
            <View key={item.label} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: item.color,
                }}
              />
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyMedium") }}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </AppCard>
  );
}
