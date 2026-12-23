import { MaterialIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useAppTheme } from "@/hooks/use-app-theme";

export default function PublicTabsLayout() {
  const { theme } = useAppTheme();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.surfaceContainerLowest },
        headerTintColor: theme.colors.onSurface,
        headerTitleStyle: { fontWeight: "700" },
        headerShadowVisible: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.onSurfaceVariant,
        tabBarStyle: {
          backgroundColor: theme.colors.surfaceContainerLowest,
          borderTopColor: theme.colors.outlineVariant,
          borderTopWidth: 1,
          height: 64,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="home" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="colleges"
        options={{
          title: "Colleges",
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="school" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="notices"
        options={{
          title: "Notices",
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="notifications" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="admissions"
        options={{
          title: "Admissions",
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="how-to-reg" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="menu" size={size} color={color as string} />
          ),
        }}
      />
    </Tabs>
  );
}
