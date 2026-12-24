import { router } from "expo-router";
import { EmptyState } from "@/components/empty-state";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";

export default function NotFoundRoute() {
  return (
    <ScreenContainer
      hero={
        <CurvedHero
          title="Page Not Found"
          subtitle="This screen could not be found in the public app."
          showBack
          onBack={() => router.replace("/(public)/home")}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <EmptyState
        icon="error-outline"
        tone="coral"
        title="Page not found"
        description="The screen you tried to open does not exist or may have moved."
        actionLabel="Go to Home"
        onAction={() => router.replace("/(public)/home")}
      />
    </ScreenContainer>
  );
}
